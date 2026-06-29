import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, shell } from 'electron'
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import DiscordRPC from 'discord-rpc'
import { Buffer } from 'buffer'
import fs from 'fs'
import process from 'process'
import { exec } from 'child_process'

// When the app is launched without a terminal (e.g. double-clicking the .app), stdout is a
// broken pipe. console.log throws EIO synchronously from inside Writable.write(), which happens
// before any uncaughtException or stream 'error' listener can run, so Electron logs "Uncaught
// Exception" and may crash. Patching console at the call site is the only reliable interception.
;(function patchConsoleForBrokenPipe() {
    const safe = (fn) => function(...args) {
        try { fn.apply(console, args); } catch (e) { if (e.code !== 'EIO' && e.code !== 'EPIPE') throw e; }
    };
    console.log   = safe(console.log);
    console.warn  = safe(console.warn);
    console.error = safe(console.error);
    console.info  = safe(console.info);
    console.debug = safe(console.debug);
    process.stdout.on('error', (e) => { if (e.code !== 'EIO' && e.code !== 'EPIPE') throw e; });
    process.stderr.on('error', (e) => { if (e.code !== 'EIO' && e.code !== 'EPIPE') throw e; });
    process.on('uncaughtException', (e) => { if (e.code === 'EIO' || e.code === 'EPIPE') return; process.exit(1); });
})()

let pendingDeepLink = null

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
    app.quit()
    process.exit(0)
} else {
    app.on('second-instance', (_event, argv) => {
        const url = argv.find(a => a.startsWith('synx://'))
        if (url) handleDeepLink(url)
        if (mainWindow) showWindow()
    })
}

// Must be registered before whenReady — macOS fires open-url before the app is ready
app.on('open-url', (event, url) => {
    event.preventDefault()
    handleDeepLink(url)
})

let isConnecting = false
let msSockets = []
let msConnected = false
let hasEverConnected = false
let hasEmittedDisconnect = false
let consoleHistory = []
let _maxLogCount = 720;
let _preserveLogs = false;

let logQueue = []
let logFlushTimer = null

function enqueueLog(message) {
    if (typeof message !== 'string') message = JSON.stringify(message)
    consoleHistory.push({ type: 'output', message })
    if (consoleHistory.length > _maxLogCount) consoleHistory.splice(0, consoleHistory.length - _maxLogCount)

    logQueue.push(message)

    if (!logFlushTimer) {
        logFlushTimer = setTimeout(() => {
            const combinedMessage = logQueue.join('\\n')
            logQueue = []
            logFlushTimer = null

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('macsploit:message', { type: 'output', message: combinedMessage })
            }
            if (consoleWindow && !consoleWindow.isDestroyed()) {
                consoleWindow.webContents.send('macsploit:message', { type: 'output', message: combinedMessage })
            }
            if (_preserveLogs) {
                try { fs.writeFileSync(path.join(app.getPath('userData'), 'console_history.json'), JSON.stringify(consoleHistory)); } catch(e) {}
            }
        }, 50) 
    }
}

const clientId = '1480805181405925427' 
DiscordRPC.register(clientId)
const rpc = new DiscordRPC.Client({ transport: 'ipc' })

const require = createRequire(
    import.meta.url)
const __filename = fileURLToPath(
    import.meta.url)
const __dirname = dirname(__filename)

const { applyWindowEffects } = require('./effects.cjs');
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

let mainWindow = null
let consoleWindow = null

let tray = null
let logStream = null
let currentThemeId = 'hollywood-classic'
const editorWindows = new Map()

ipcMain.on('theme:change', (event, themeName) => {
    if (themeName) currentThemeId = themeName
    if (consoleWindow && !consoleWindow.isDestroyed()) {
        consoleWindow.webContents.send('theme:changed', themeName)
    }
    for (const [, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed()) {
            data.window.webContents.send('theme:changed', themeName)
        }
    }
})

ipcMain.on('set-discord-activity', async(event, tabName) => {
    if (!rpc) return

    await rpc.setActivity({
        details: `Editing ${tabName || 'Untitled tab'}`,
        state: 'Synapse V3',
        largeImageKey: 'logo',
        largeImageText: 'Synapse V3',
        startTimestamp: new Date(),
        instance: false,
    })
})

ipcMain.handle('get-current-theme-id', async () => {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json')
    if (fs.existsSync(settingsPath)) {
      const data = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
      if (data.selectedTheme) return data.selectedTheme
    }
  } catch (err) {}
  return currentThemeId
})

rpc.login({ clientId }).catch(console.error)

import net from 'net'
import zlib from 'zlib'
import express from 'express'
import { Server } from 'socket.io'
import http from 'http'

const appServer = express()
appServer.use((req, res, next) => {
    let raw = ''
    req.on('data', chunk => raw += chunk)
    req.on('end', () => {
        try { req.body = JSON.parse(raw) } 
        catch (e) { req.body = raw }
        next()
    })
})

const bridgeServer = http.createServer(appServer)
const io = new Server(bridgeServer, {
    cors: { origin: '*' }
})

appServer.post('/data', (req, res) => {
    // broadcast data to Electron renderer
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('roblox:data', req.body)
    }
    io.emit('roblox:data', req.body)
    res.status(200).send('OK')
})

appServer.post('/log', (req, res) => {
    let msg = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    // console.log('[Bridge Server] /log hit! Length:', msg.length);
    enqueueLog(msg)
    res.status(200).send('OK')
})

bridgeServer.on('error', (err) => {
    console.warn('[Bridge Server] Failed to listen on port 7900:', err.message)
})

bridgeServer.listen(7900, () => {
    console.log('[Bridge Server] Listening on port 7900')
})

const IpcTypes = {
    IPC_EXECUTE: 0,
    IPC_SETTING: 1
};

const OPIUM_PORTS = [8392, 8393, 8394, 8395, 8396, 8397];
let injectorType = null; // 'macsploit' or 'opiumware'

const MessageTypes = {
    PRINT: 1,
    ERROR: 2
};

function opiumConnect(targetPort) {
    return new Promise(async (resolve, reject) => {
        let connectedPorts = [];
        let portsToTry = typeof targetPort === 'number' ? [targetPort] : [5553, 5554, 5555, 5556, 5557, 5558, 5559, 5560, 5561, 5562];
        for (let port of portsToTry) {
            try {
                const socket = await new Promise((res, rej) => {
                    const sock = net.createConnection({ host: '127.0.0.1', port }, () => res(sock));
                    sock.on('error', rej);
                    setTimeout(() => rej(new Error('timeout')), 200);
                });
                
                msSockets.push(socket);
                msConnected = true;
                injectorType = 'opiumware';
                hasEverConnected = true;
                hasEmittedDisconnect = false;
                connectedPorts.push(port);
                
                socket.on('error', () => {
                    msSockets = msSockets.filter(s => s !== socket);
                    if (msSockets.length === 0) msDisconnect();
                });
                
                socket.on('close', () => {
                    msSockets = msSockets.filter(s => s !== socket);
                    if (msSockets.length === 0) msDisconnect();
                });
            } catch (err) {}
        }
        if (connectedPorts.length > 0) resolve({ pid: null, injector: 'opiumware', ports: connectedPorts });
        else reject(new Error('Failed to connect to Opiumware on any port'));
    });
}

function msConnect(targetPort) {
    let didEmitDisconnect = false;

    function emitDisconnect() {
        if (!msConnected || hasEmittedDisconnect) return;
        hasEmittedDisconnect = true;
        msConnected = false;
        msSockets = [];
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('macsploit:disconnected');
    }
    
    return new Promise(async (resolve, reject) => {
        let connectedPorts = [];
        let portsToTry = typeof targetPort === 'number' ? [targetPort] : [5553, 5554, 5555, 5556, 5557, 5558, 5559, 5560, 5561, 5562];
        for (let port of portsToTry) {
            try {
                const socket = new net.Socket();
                socket.setKeepAlive(true);
                
                await new Promise((res, rej) => {
                    const timeout = setTimeout(() => { socket.destroy(); rej(new Error('timeout')); }, 300);
                    socket.connect(port, '127.0.0.1', () => {
                        clearTimeout(timeout);
                        res();
                    });
                    socket.on('error', rej);
                });
                
                msSockets.push(socket);
                msConnected = true;
                injectorType = 'macsploit';
                hasEverConnected = true;
                hasEmittedDisconnect = false;
                connectedPorts.push(port);

                socket.on('data', (data) => {
                    try {
                        if (data.length < 16) return;
                        const type = data[0];
                        if (type !== 0 && type !== 1 && type !== MessageTypes.PRINT && type !== MessageTypes.ERROR) return;
                        const length = data.subarray(8, 16).readBigUInt64LE();
                        const message = data.subarray(16, 16 + Number(length)).toString("utf-8");
                        enqueueLog(message);
                    } catch (err) {}
                });

                socket.on('error', (err) => {
                    msSockets = msSockets.filter(s => s !== socket);
                    if (msSockets.length === 0) emitDisconnect();
                });

                socket.on('close', () => {
                    msSockets = msSockets.filter(s => s !== socket);
                    if (msSockets.length === 0) emitDisconnect();
                });
                socket.on('end', () => {});
                
            } catch (err) {}
        }
        
        if (connectedPorts.length > 0) resolve({ pid: null, injector: 'macsploit', ports: connectedPorts });
        else reject(new Error('Connection failed'));
    });
}

function msConnectAuto(targetPort) {
    return new Promise(async (resolve, reject) => {
        try {
            const result = await msConnect(targetPort);
            resolve(result);
            return;
        } catch (err) { }
        
        try {
            const result = await opiumConnect(targetPort);
            resolve(result);
        } catch (err) {
            reject(new Error('Could not connect to MacSploit or Opiumware'));
        }
    });
}

function msDisconnect() {
    for (const socket of msSockets) {
        if (socket) socket.destroy();
    }
    msSockets = [];
    msConnected = false;
    hasEmittedDisconnect = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('macsploit:disconnected');
    }
}

let _sendQueue = Promise.resolve();

function msSend(script) {
    if (msSockets.length === 0 && injectorType !== 'opiumware') {
        throw new Error('Not connected')
    }
    
    // Ensure scripts end with a newline to prevent parsing issues with comments on last line
    // and a null byte as many C/C++ IPC parsers incorrectly rely on null-termination.
    if (!script.endsWith('\n')) script += '\n';
    
    const sendTask = () => {
        if (injectorType === 'opiumware') {
            // Opiumware: create fresh connection for each send
            return new Promise(async (resolve, reject) => {
            console.log('[Opiumware] Sending script...');
            const PORTS = [8392, 8393, 8394, 8395, 8396, 8397];
            let sent = false;
            
            for (const port of PORTS) {
                try {
                    const socket = await new Promise((res, rej) => {
                        const sock = net.createConnection({ host: '127.0.0.1', port }, () => res(sock));
                        sock.on('error', rej);
                    });
                    
                    const fullScript = `OpiumwareScript ${script}`;
                    console.log(`[Opiumware] Connected on port ${port}, sending: ${fullScript}`);
                    
                    await new Promise((onResolve, onReject) => {
                        zlib.deflate(Buffer.from(fullScript, 'utf8'), (err, compressed) => {
                            if (err) return onReject(err);
                            socket.write(compressed, (werr) => {
                                if (werr) return onReject(werr);
                                console.log(`[Opiumware] Script sent (${compressed.length} bytes)`);
                                onResolve();
                            });
                        });
                    });
                    
                    socket.end();
                    sent = true;
                    resolve();
                    return;
                } catch (err) {
                    console.log(`[Opiumware] Failed on port ${port}: ${err.message}`);
                }
            }
            
            if (!sent) {
                reject(new Error('Failed to send to Opiumware on any port'));
            }
        })
    } else {
        // MacSploit: use persistent connection
        if (msSockets.length === 0 || !msConnected) {
            throw new Error('Not connected to MacSploit')
        }
        
        return new Promise((resolve, reject) => {
            const encoded = Buffer.from(script, 'utf-8');
            const length = encoded.length;
            
            // Build message: 1 byte type + 7 padding + 8 bytes length + script
            const data = Buffer.alloc(16 + length);
            data.writeUInt8(IpcTypes.IPC_EXECUTE, 0);
            // bytes 1-7 are padding (zero)
            data.writeBigUInt64LE(BigInt(length), 8);
            encoded.copy(data, 16);

            const timeout = setTimeout(() => {
                reject(new Error('Write timeout'));
            }, 5000);

            msSockets.forEach(s => s.write(data, (err) => {
                clearTimeout(timeout);
                if (err) {
                    reject(err)
                } else {
                    // add slight delay to ensure payload goes reliably
                    setTimeout(resolve, 50);
                }
            }));
        })
    }
    }
    
    // Chains the new send task to the queue, absorbing earlier errors so the queue never breaks permanently
    _sendQueue = _sendQueue.catch(() => {}).then(sendTask);
    return _sendQueue;
}

ipcMain.handle('settings:save', async (_, settings) => {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json')
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2))
    return { success: true }
  } catch (err) {

    return { success: false, error: err.message }
  }
})

ipcMain.handle('settings:load', async () => {
  try {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json')
    if (fs.existsSync(settingsPath)) {
      const data = fs.readFileSync(settingsPath, 'utf-8')
      return JSON.parse(data)
    }
    return {}
  } catch (err) {

    return {}
  }
})

ipcMain.handle('window:setTransparency', async (_, enabled, vibrancyType = 'dark') => {
  if (!mainWindow || mainWindow.isDestroyed()) {

    return false
  }
  
  try {
    if (enabled) {
      mainWindow.setBackgroundColor('#00000000')

      
      if (process.platform === 'darwin') {
        try {
          mainWindow.setVibrancy(vibrancyType || 'appearance-based')

        } catch (err) {
          console.warn('[Transparency] Vibrancy failed, trying fallback:', err.message)
          try {
            mainWindow.setVibrancy('appearance-based')

          } catch (fallbackErr) {
            console.warn('[Transparency] Fallback vibrancy also failed:', fallbackErr.message)
          }
        }
      }
    } else {
      mainWindow.setBackgroundColor('#1c1917')

      
      if (process.platform === 'darwin') {
        try {
          mainWindow.setVibrancy(null)

        } catch (err) {
          console.warn('[Transparency] Failed to remove vibrancy:', err.message)
        }
      }
    }
    
    return true
  } catch (err) {

    return false
  }
})




ipcMain.handle('macsploit:attach', async (_, port) => {
    try {
        const wasConnected = hasEverConnected;
        const result = await msConnectAuto(port);
        if (!_preserveLogs && !wasConnected) {
            consoleHistory = [];
            if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.webContents.send('console:clear');
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('console:clear');
        }
        return result;
    } catch (err) {
        return null;
    }
})

ipcMain.handle('macsploit:detach', async () => {

    msDisconnect()
    return { success: true }
})

ipcMain.handle('macsploit:execute', async (_, script) => {
    try {
        await msSend(script)
        return { success: true }
    } catch (err) {

        return { success: false, error: err.message }
    }
})

ipcMain.handle('macsploit:getAutoexec', async () => {
    try {
        const autoexecPath = join(app.getPath('documents'), 'autoexec')
        if (!fs.existsSync(autoexecPath)) return []

        const entries = fs.readdirSync(autoexecPath, { withFileTypes: true })
        const scripts = []
        for (const e of entries) {
            if (e.isFile() && (e.name.endsWith('.lua') || e.name.endsWith('.txt') || e.name.endsWith('.luau'))) {
                const content = fs.readFileSync(join(autoexecPath, e.name), 'utf8')
                scripts.push({ filename: e.name, content })
            }
        }
        return scripts
    } catch (err) {
        console.warn('[Autoexec] Failed to read:', err.message)
        return []
    }
})

ipcMain.handle('macsploit:getConsoleHistory', () => {
    return consoleHistory
})

ipcMain.on('console:updateSettings', (_, s) => {
    if (s.maxLogCount !== undefined) {
        _maxLogCount = s.maxLogCount;
        if (consoleHistory.length > _maxLogCount) consoleHistory.splice(0, consoleHistory.length - _maxLogCount);
    }
    if (s.preserveLogs !== undefined) {
        _preserveLogs = s.preserveLogs;
        if (!_preserveLogs) {
            try { fs.unlinkSync(path.join(app.getPath('userData'), 'console_history.json')); } catch(e) {}
        }
    }
})

ipcMain.on('console:print', (_, m) => enqueueLog(m));

ipcMain.on('console:clear', () => {
    consoleHistory = []
    if (consoleWindow && !consoleWindow.isDestroyed()) {
        consoleWindow.webContents.send('console:clear')
    }
})

ipcMain.handle('macsploit:isAttached', () => {
    return msConnected
})

ipcMain.handle('macsploit:status', () => {
    return { connected: msConnected }
})

ipcMain.handle('macsploit:scan', async () => {

    const instances = []
    for (let port = 5553; port <= 5562; port++) {
        try {
            const socket = new net.Socket()
            await new Promise((resolve) => {
                const timeout = setTimeout(() => {
                    socket.destroy()
                    resolve()
                }, 100)
                
                socket.connect(port, '127.0.0.1', () => {
                    clearTimeout(timeout)
                    socket.destroy()
                    instances.push({ port })

                    resolve()
                })
                
                socket.on('error', () => {
                    clearTimeout(timeout)
                    resolve()
                })
            })
        } catch {}
    }

    return instances
})

function startLogFile() {
    const logPath = join(app.getPath('userData'), 'console.log')
    logStream = fs.createWriteStream(logPath, { flags: 'a' })
    logStream.write(`\n--- Session started: ${new Date().toISOString()} ---\n`)
}

function stopLogFile() {
    if (logStream) {
        logStream.end()
        logStream = null
    }
}

function buildTrayIcon() {
    const base = isDev ?
        join(__dirname, '../public/assets') :
        join(process.resourcesPath, 'assets')

    let icon
    try {
        icon = nativeImage.createFromPath(join(base, 'tray.png'))
        if (icon.isEmpty()) throw new Error('file not found or unreadable')
    } catch (err) {
        console.warn('[Tray] Icon load failed:', err.message)
        icon = nativeImage.createEmpty()
    }
    icon.setTemplateImage(true)
    return icon
}

function hideToTray() {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.hide()
    if (process.platform === 'darwin') app.dock.hide()
}

function showWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.show()
    mainWindow.focus()
    if (process.platform === 'darwin') app.dock.show()
}

function buildContextMenu() {
    return Menu.buildFromTemplate([{
            label: 'Show hollywood',
            click: () => showWindow(),
        },
        { type: 'separator' },
        {
            label: 'Quit',
            click: () => {
                app.isQuitting = true
                app.quit()
            },
        },
    ])
}

function createTray() {
    if (tray) return

    tray = new Tray(buildTrayIcon())
    tray.setToolTip('hollywood')
    tray.setContextMenu(buildContextMenu())

    tray.on('click', () => {
        if (!mainWindow || mainWindow.isDestroyed()) return
        if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
            if (mainWindow.isFocused()) {
                hideToTray()
            } else {
                showWindow()
            }
        } else {
            showWindow()
        }
    })
}

function destroyTray() {
    if (tray) {
        tray.destroy()
        tray = null
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 500,
        minWidth: 600,
        minHeight: 400,
        useContentSize: true,
        frame: false,
        transparent: process.platform === 'darwin',
        backgroundColor: '#00000000',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: join(__dirname, 'preload.cjs'),
        },
    })
    
    applyWindowEffects(mainWindow, { effect: 'mica' });

    if (isDev) {
        mainWindow.loadURL('http://localhost:5173')
        mainWindow.webContents.on('did-finish-load', () => {
            mainWindow.webContents.openDevTools({ mode: 'detach' })
        })
    } else {
        mainWindow.loadFile(join(__dirname, '../web-dist/index.html'))
        mainWindow.webContents.on('did-finish-load', () => {
            mainWindow.webContents.openDevTools({ mode: 'detach' })
        })
    }

    mainWindow.on('destroyed', () => {
        mainWindow = null
    })
    mainWindow.on('minimize', () => {
        mainWindow.minimize()
    })

    mainWindow.on('close', (e) => {
        if (app.isQuitting) return
        e.preventDefault()
        app.isQuitting = true
        app.quit()
    })
}


if (process.defaultApp) {
    if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('synx', process.execPath, [process.argv[1]])
    }
} else {
    app.setAsDefaultProtocolClient('synx')
}

function handleDeepLink(url) {
    if (!mainWindow || mainWindow.isDestroyed()) {
        pendingDeepLink = url
        return
    }
    // If the renderer hasn't finished loading, buffer and let it pull via IPC on mount
    if (mainWindow.webContents.isLoading()) {
        pendingDeepLink = url
        showWindow()
        return
    }
    try {
        const withoutScheme = url.replace(/^synx:\/\//, '')
        const slashIdx = withoutScheme.indexOf('/')
        const command = slashIdx === -1 ? withoutScheme : withoutScheme.slice(0, slashIdx)
        const payload = slashIdx === -1 ? '' : withoutScheme.slice(slashIdx + 1)

        if (command === 'add-bookmark') {
            const json = Buffer.from(payload, 'base64').toString('utf8')
            const data = JSON.parse(json)
            mainWindow.webContents.send('deeplink:add-bookmark', data)
            showWindow()
        }
    } catch (err) {}
}

function initializeAppFolders() {
    const userData = app.getPath('userData')
    const foldersToCreate = ['themes', 'bin', 'config', 'scripts', 'logs', 'plugins']
    
    foldersToCreate.forEach(folder => {
        const folderPath = join(userData, folder)
        try {
            if (!fs.existsSync(folderPath)) {
                fs.mkdirSync(folderPath, { recursive: true })

            }
        } catch (err) {
            console.warn(`[AppInit] Failed to create folder ${folderPath}:`, err.message)
        }
    })
    
    try {
        const autoexecPath = join(app.getPath('documents'), 'autoexec')
        if (!fs.existsSync(autoexecPath)) {
            fs.mkdirSync(autoexecPath, { recursive: true })
        }
    } catch (err) {
        console.warn(`[AppInit] Failed to create autoexec in documents:`, err.message)
    }

}


let lspProc = null;
const { spawn } = require('child_process');
ipcMain.on('lsp:start', (event) => {
    if (lspProc) lspProc.kill();
    const exe = process.platform === 'win32' ? 'Windows/lua-language-server.exe' : (process.platform === 'darwin' ? 'macOS/lua-language-server' : 'Linux/lua-language-server');
    const binPath = join(__dirname, '../bin/robloxlsp/server/bin', exe);
    const mainLua = join(__dirname, '../bin/robloxlsp/server/main.lua');
    
    if (!fs.existsSync(binPath)) { console.error("LSP missing", binPath); return; }
    
    lspProc = spawn(binPath, ['-E', mainLua], { cwd: join(__dirname, '../bin/robloxlsp/server') });
    
    let buf = '';
    lspProc.stdout.on('data', d => {
        buf += d.toString();
        while (true) {
            const m = buf.match(/^Content-Length: (\d+)\r?\n\r?\n/i);
            if (!m) break;
            const len = parseInt(m[1]);
            const headerLen = m[0].length;
            if (buf.length < headerLen + len) break;
            const str = buf.slice(headerLen, headerLen + len);
            buf = buf.slice(headerLen + len);
            try {
                if (mainWindow) mainWindow.webContents.send('lsp:message', JSON.parse(str));
            } catch (e) {}
        }
    });
});

ipcMain.on('lsp:send', (e, msg) => {
    if (!lspProc) return;
    const str = JSON.stringify(msg);
    lspProc.stdin.write(`Content-Length: ${Buffer.byteLength(str)}\r\n\r\n${str}`);
});

let openFilePath = null;

app.on('open-file', (event, path) => {
    event.preventDefault();
    openFilePath = path;
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
        mainWindow.webContents.send('app:open-file', openFilePath);
        showWindow();
    }
});

app.whenReady().then(() => {
    try {
        const hist = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'console_history.json'), 'utf8'));
        if (Array.isArray(hist)) consoleHistory = hist;
    } catch(e) {}

    initializeAppFolders()

    // Windows cold-launch: URL is passed as a CLI argument on first launch
    if (!pendingDeepLink) {
        const argUrl = process.argv.find(a => a.startsWith('synx://'))
        if (argUrl) pendingDeepLink = argUrl
    }

    createWindow()
    createTray()


    app.on('activate', () => {
        if (mainWindow) showWindow()
        else createWindow()
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
    app.isQuitting = true
    stopLogFile()
})


ipcMain.on('console:open', () => {
    if (consoleWindow && !consoleWindow.isDestroyed()) {
        consoleWindow.focus()
        return
    }
    consoleWindow = new BrowserWindow({
        width: 800,
        height: 500,
        minWidth: 400,
        minHeight: 200,
        title: 'Console',
        frame: false,
        roundedCorners: false,
        backgroundColor: '#1c1917',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false,
            preload: join(__dirname, 'preload.cjs'),
        },
    })
    if (isDev) {
        consoleWindow.loadURL('http://localhost:5173/?window=console')
    } else {
        consoleWindow.loadFile(join(__dirname, '../web-dist/Console.html'))
    }
    consoleWindow.on('closed', () => { consoleWindow = null })
})

ipcMain.on('console:minimize', () => { if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.minimize() })
ipcMain.on('console:maximize', () => { if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.isMaximized() ? consoleWindow.restore() : consoleWindow.maximize() })
ipcMain.on('console:close', () => { if (consoleWindow && !consoleWindow.isDestroyed()) consoleWindow.close() })

// Undocked editor windows
ipcMain.handle('editor:open', async (_, { tabId, content, title }) => {
    if (editorWindows.has(tabId)) {
        const existing = editorWindows.get(tabId)
        if (!existing.window.isDestroyed()) { existing.window.focus(); return }
    }
    editorWindows.set(tabId, { content, title, tabId })
    const win = new BrowserWindow({
        width: 900,
        height: 600,
        minWidth: 400,
        minHeight: 300,
        title: title || 'Editor',
        frame: false,
        roundedCorners: false,
        backgroundColor: '#1c1917',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false,
            preload: join(__dirname, 'preload.cjs'),
        },
    })
    editorWindows.get(tabId).window = win
    if (isDev) {
        win.loadURL(`http://localhost:5173/?window=editor&tabId=${tabId}`)
    } else {
        win.loadFile(join(__dirname, '../web-dist/Editor.html'), { query: { window: 'editor', tabId: String(tabId) } })
    }
    win.on('closed', () => { editorWindows.delete(tabId) })
    win.webContents.once('did-finish-load', () => {
        win.webContents.send('theme:changed', currentThemeId)
    })
})

ipcMain.handle('editor:getContent', async (event) => {
    // Find which tabId belongs to this webContents
    for (const [tabId, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed() && data.window.webContents.id === event.sender.id) {
            return { tabId, content: data.content, title: data.title }
        }
    }
    return null
})

ipcMain.on('editor:update', (event, { tabId, content }) => {
    if (editorWindows.has(tabId)) editorWindows.get(tabId).content = content
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('editor:updated', { tabId, content })
    }
})

ipcMain.on('editor:execute', (event) => {
    // Find which tab this came from and relay execute to main window
    for (const [tabId, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed() && data.window.webContents.id === event.sender.id) {
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('editor:executeTab', { tabId })
            }
            break
        }
    }
})

ipcMain.on('editor:minimize', (event) => {
    for (const [, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed() && data.window.webContents.id === event.sender.id) { data.window.minimize(); break }
    }
})
ipcMain.on('editor:maximize', (event) => {
    for (const [, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed() && data.window.webContents.id === event.sender.id) {
            data.window.isMaximized() ? data.window.restore() : data.window.maximize(); break
        }
    }
})
ipcMain.on('editor:close', (event) => {
    for (const [, data] of editorWindows) {
        if (data.window && !data.window.isDestroyed() && data.window.webContents.id === event.sender.id) { data.window.close(); break }
    }
})

ipcMain.on('win:minimize', () => {
    if (mainWindow) mainWindow.minimize()
})

ipcMain.on('win:maximize', () => {
    if (mainWindow && mainWindow.isMaximized()) mainWindow.restore()
    else if (mainWindow) mainWindow.maximize()
})

ipcMain.on('win:close', () => {
    app.isQuitting = true
    app.quit()
})

ipcMain.on('win:alwaysOnTop', (_, value) => {
    if (mainWindow) mainWindow.setAlwaysOnTop(value)
})

ipcMain.on('win:transparent', (_, value) => {
    const configPath = join(app.getPath('userData'), 'config.json')
    let config = {}
    try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')) } catch (_err) { /* ignore missing/malformed config */ }
    config.transparentWindow = value
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2))
})

ipcMain.on('win:tray', (_, value) => {
    if (value) createTray()
    else {
        destroyTray()
        showWindow()
    }
})

ipcMain.on('log:toggle', (_, value) => {
    if (value) startLogFile()
    else stopLogFile()
})

ipcMain.on('log:write', (_, message) => {
    if (logStream) logStream.write(`[${new Date().toISOString()}] ${message}\n`)
})

ipcMain.handle('macsploit:getRobloxProcesses', async () => {
    return new Promise((resolve) => {
        const isWin = process.platform === 'win32'
        const cmd = isWin 
            ? 'tasklist /fi "imagename eq RobloxPlayerBeta.exe" /fo csv /nh'
            : 'ps -e -o pid,comm | grep -v RobloxCrash | grep RobloxPlayer'
            
        exec(cmd, (err, stdout) => {
            if (err) return resolve([])
            
            const processes = []
            const lines = stdout.split('\n').filter(l => l.trim())
            
            for (const line of lines) {
                if (isWin) {
                    if (line.includes('INFO: No tasks')) continue
                    const parts = line.split('","')
                    if (parts.length > 1) {
                        processes.push({
                            pid: parseInt(parts[1], 10),
                            name: 'RobloxPlayerBeta.exe'
                        })
                    }
                } else {
                    const parts = line.trim().split(/\s+/)
                    if (parts.length >= 2) {
                        processes.push({
                            pid: parseInt(parts[0], 10),
                            name: 'RobloxPlayer (Mac)'
                        })
                    }
                }
            }
            resolve(processes)
        })
    })
})

ipcMain.handle('deeplink:consume-pending', () => {
    const link = pendingDeepLink
    pendingDeepLink = null
    return link
})

ipcMain.handle('win:getSilentLaunch', () => {
    const configPath = join(app.getPath('userData'), 'config.json')
    try {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
        return config.silentLaunch || false
    } catch (_err) { return false }
})

ipcMain.on('win:silentLaunch', (_, value) => {
    const configPath = join(app.getPath('userData'), 'config.json')
    let config = {}
    try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')) } catch (_err) { /* ignore missing/malformed config */ }
    config.silentLaunch = value
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2))
})

ipcMain.handle('app:getOpenFilePath', () => {
    const p = openFilePath;
    openFilePath = null; // Clear it after reading
    return p;
})

ipcMain.handle('dialog:selectDirectory', async() => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('dialog:selectFile', async() => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile']
    })
    return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('dialog:saveFileDialog', async(_, defaultPath) => {
    const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: defaultPath
    })
    return result.canceled ? null : result.filePath
})

ipcMain.handle('fs:readDir', async(_, dirPath) => {
    try {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true })
        return entries.map(e => ({
            name: e.name,
            isDir: e.isDirectory(),
            path: join(dirPath, e.name),
        }))
    } catch (_err) { return [] }
})

ipcMain.handle('fs:deleteFile', async(_, filePath) => {
    try {
        fs.unlinkSync(filePath)
        return { success: true }
    } catch (err) {

        return { success: false, error: err.message }
    }
})

ipcMain.handle('fs:readFile', async(_, filePath) => {
    try {
        const content = fs.readFileSync(filePath, 'utf-8')
        return content
    } catch (err) {

        return null
    }
})

ipcMain.handle('fs:openFile', async(_, filePath) => {
    try {
        require('child_process').exec(`open "${filePath}"`)
        return { success: true }
    } catch (err) {

        return { success: false, error: err.message }
    }
})

ipcMain.handle('fs:showItemInFolder', async(_, filePath) => {
    try {
        require('electron').shell.showItemInFolder(filePath)
        return { success: true }
    } catch (err) {

        return { success: false, error: err.message }
    }
})

ipcMain.handle('theme:getUserThemesDir', () => {
    const themesDir = join(app.getPath('userData'), 'themes')
    if (!fs.existsSync(themesDir)) {
        fs.mkdirSync(themesDir, { recursive: true })
    }
    return themesDir
})

ipcMain.handle('theme:listCustomThemes', async () => {
    const themesDir = join(app.getPath('userData'), 'themes')
    if (!fs.existsSync(themesDir)) return []
    try {
        const entries = fs.readdirSync(themesDir, { withFileTypes: true })
        const themes = []
        for (const entry of entries) {
            if (!entry.isDirectory()) continue
            const dir = join(themesDir, entry.name)
            const cssPath = join(dir, 'theme.css')
            const scssFiles = fs.readdirSync(dir).filter(f => f.endsWith('.scss') && !f.startsWith('_'))
            const hasCss = fs.existsSync(cssPath)
            const hasScss = scssFiles.length > 0
            if (!hasCss && !hasScss) continue
            let meta = { id: entry.name, name: entry.name }
            try { meta = { ...meta, ...JSON.parse(fs.readFileSync(join(dir, 'theme.json'), 'utf8')) } } catch {}
            themes.push({ ...meta, id: entry.name, path: hasCss ? cssPath : join(dir, scssFiles[0]), scss: !hasCss })
        }
        return themes
    } catch { return [] }
})

ipcMain.handle('theme:loadCustomTheme', async (_, { path: themePath, scss }) => {
    try {
        if (scss) {
            const sass = await import('sass')
            const result = sass.compile(themePath, { loadPaths: [path.dirname(themePath)], quietDeps: true })
            return result.css
        }
        return fs.readFileSync(themePath, 'utf8')
    } catch (err) {
        console.error('[theme:loadCustomTheme]', err.message)
        return null
    }
})

ipcMain.handle('theme:openThemesFolder', () => {
    const themesDir = join(app.getPath('userData'), 'themes')
    if (!fs.existsSync(themesDir)) {
        fs.mkdirSync(themesDir, { recursive: true })
    }
    require('electron').shell.openPath(themesDir)
})

ipcMain.handle('plugin:list', async () => {
    const pluginsDir = join(app.getPath('userData'), 'plugins')
    if (!fs.existsSync(pluginsDir)) return []
    try {
        const files = fs.readdirSync(pluginsDir).filter(f => f.endsWith('.json'))
        return files.map(file => {
            try {
                const data = JSON.parse(fs.readFileSync(join(pluginsDir, file), 'utf-8'))
                return { ...data, id: data.id || file.replace('.json', '') }
            } catch (e) { return null }
        }).filter(Boolean)
    } catch (e) { return [] }
})

ipcMain.handle('plugin:openDir', () => {
    const pluginsDir = join(app.getPath('userData'), 'plugins')
    if (!fs.existsSync(pluginsDir)) {
        fs.mkdirSync(pluginsDir, { recursive: true })
    }
    require('electron').shell.openPath(pluginsDir)
})

ipcMain.on('app:restart', () => {
    app.relaunch()
    app.exit()
})

ipcMain.handle('updater:start', async (event) => {
    try {
        const repo = 'FearIsTheBest/synapse-ui';
        const response = await fetch(`https://api.github.com/repos/${repo}/git/trees/main?recursive=1`);
        if (response.status === 403) throw new Error('GitHub API rate limit exceeded.');
        if (!response.ok) throw new Error('Failed to fetch github tree');
        const data = await response.json();
        
        const crypto = require('crypto');
        let filesToUpdate = data.tree.filter(item => item.type === 'blob');
        
        // Filter out ignored dirs
        filesToUpdate = filesToUpdate.filter(f => 
            !f.path.startsWith('.github') && 
            !f.path.startsWith('node_modules') && 
            !f.path.startsWith('.git') &&
            !f.path.startsWith('dist') &&
            !f.path.includes('Azurite') &&
            !f.path.includes('azurite')
        );

        let updatedCount = 0;
        let totalCount = filesToUpdate.length;
        
        // When ASAR unpack is used in Mac/Windows builds, things get routed slightly differently.
        const basePath = app.getAppPath().includes('app.asar') 
            ? app.getAppPath() + '.unpacked'
            : app.getAppPath();
        
        for (let i = 0; i < filesToUpdate.length; i++) {
            const item = filesToUpdate[i];
            const localPath = join(basePath, item.path);
            let needsUpdate = false;
            
            try {
                if (fs.existsSync(localPath)) {
                    // Try to safely check if it's a directory
                    try {
                        const stats = fs.statSync(localPath);
                        if (stats.isDirectory()) continue;
                    } catch(e) {}
                    
                    try {
                        const content = fs.readFileSync(localPath);
                        const header = `blob ${content.length}\0`;
                        const shasum = crypto.createHash('sha1');
                        shasum.update(header);
                        shasum.update(content);
                        const localSha = shasum.digest('hex');
                        
                        if (localSha !== item.sha) {
                            needsUpdate = true;
                        }
                    } catch (e) {
                        console.error('Cannot read file for hash:', localPath, e);
                    }
                } else {
                    if (item.path.startsWith('electron/') || !item.path.includes('/')) {
                        needsUpdate = true;
                    }
                }
                
                if (needsUpdate) {
                    const rawUrl = `https://raw.githubusercontent.com/${repo}/main/${item.path}`;
                    const fileRes = await fetch(rawUrl);
                    if (fileRes.ok) {
                        const buf = Buffer.from(await fileRes.arrayBuffer());
                        const dir = dirname(localPath);
                        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                        fs.writeFileSync(localPath, buf);
                        updatedCount++;
                    }
                }
            } catch (err) {
                console.error(`Failed to update ${item.path}:`, err);
            }
            
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('updater:progress', {
                    updated: updatedCount,
                    total: totalCount,
                    currentFile: item.path,
                    checked: i + 1,
                    needsUpdate
                });
            }
        }
        
        return { success: true, updatedCount, totalCount };
    } catch (err) {
        return { success: false, error: err.message };
    }
})