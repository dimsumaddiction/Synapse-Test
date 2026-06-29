const { ipcMain, contextBridge, ipcRenderer } = require('electron')

const api = {
    minimize: () => ipcRenderer.send('win:minimize'),
    maximize: () => ipcRenderer.send('win:maximize'),
    close: () => ipcRenderer.send('win:close'),
    selectDirectory: () => ipcRenderer.invoke('dialog:selectDirectory'),
    selectFile: () => ipcRenderer.invoke('dialog:selectFile'),
    saveFileDialog: (name) => ipcRenderer.invoke('dialog:saveFileDialog', name),
    saveFile: (path, data) => ipcRenderer.invoke('fs:saveFile', path, data),
    readDir: (path) => ipcRenderer.invoke('fs:readDir', path),
    deleteFile: (path) => ipcRenderer.invoke('fs:deleteFile', path),
    readFile: (path) => ipcRenderer.invoke('fs:readFile', path),
    openFile: (path) => ipcRenderer.invoke('fs:openFile', path),
    getOpenFilePath: () => ipcRenderer.invoke('app:getOpenFilePath'),
    onOpenFile: (cb) => {
        const handler = (_, path) => cb(path);
        ipcRenderer.on('app:open-file', handler);
        return () => ipcRenderer.removeListener('app:open-file', handler);
    },
    showItemInFolder: (path) => ipcRenderer.invoke('fs:showItemInFolder', path),
    setActivity: (tabName) => ipcRenderer.send('set-discord-activity', tabName),
    saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
    loadSettings: () => ipcRenderer.invoke('settings:load'),
    getCurrentTheme: () => ipcRenderer.invoke('get-current-theme'),
    getCurrentThemeId: () => ipcRenderer.invoke('get-current-theme-id'),

    setAlwaysOnTop: (v) => ipcRenderer.send('win:alwaysOnTop', v),
    setTransparent: (v) => ipcRenderer.send('win:transparent', v),
    setWindowTransparency: (enabled, vibrancyType) => ipcRenderer.invoke('window:setTransparency', enabled, vibrancyType),
    restartApp: () => ipcRenderer.send('app:restart'),
    setTray: (v) => ipcRenderer.send('win:tray', v),
    setSilentLaunch: (v) => ipcRenderer.send('win:silentLaunch', v),
    getSilentLaunch: () => ipcRenderer.invoke('win:getSilentLaunch'),

    toggleLogToFile: (v) => ipcRenderer.send('log:toggle', v),
    writeLog: (m) => ipcRenderer.send('log:write', m),

    onDeepLink: (callback) => {
        const handler = (_, data) => callback(data)
        ipcRenderer.on('deeplink:add-bookmark', handler)
        return () => ipcRenderer.removeListener('deeplink:add-bookmark', handler)
    },
    consumePendingDeepLink: () => ipcRenderer.invoke('deeplink:consume-pending'),

    notifyThemeChange: (themeName) => ipcRenderer.send('theme:change', themeName),
    onThemeChange: (callback) => {
        const handler = (_, themeName) => callback(themeName)
        ipcRenderer.on('theme:changed', handler)
        return () => ipcRenderer.removeListener('theme:changed', handler)
    },

    msAttach: (port) => ipcRenderer.invoke('macsploit:attach', port),
    msDetach: () => ipcRenderer.invoke('macsploit:detach'),
    msExecute: (script) => ipcRenderer.invoke('macsploit:execute', script),
    msGetAutoexec: () => ipcRenderer.invoke('macsploit:getAutoexec'),
    msIsAttached: () => ipcRenderer.invoke('macsploit:isAttached'),
    msStatus: () => ipcRenderer.invoke('macsploit:status'),
    msScan: () => ipcRenderer.invoke('macsploit:scan'),
    getRobloxProcesses: () => ipcRenderer.invoke('macsploit:getRobloxProcesses'),
    getConsoleHistory: () => ipcRenderer.invoke('macsploit:getConsoleHistory'),
    clearConsole: () => ipcRenderer.send('console:clear'),
    getDirname: () => __dirname,
    
    startLsp: () => ipcRenderer.send('lsp:start'),
    sendLsp: (msg) => ipcRenderer.send('lsp:send', msg),
    onLspMessage: (callback) => ipcRenderer.on('lsp:message', (_, msg) => callback(msg)),
    openConsole: () => ipcRenderer.send('console:open'),
    onMsDisconnected: (cb) => {
        ipcRenderer.on('macsploit:disconnected', cb)
        return () => ipcRenderer.removeListener('macsploit:disconnected', cb)
    },
    onMsMessage: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('macsploit:message', handler)
        return () => ipcRenderer.removeListener('macsploit:message', handler)
    },
    onConsoleClear: (cb) => {
        const handler = () => cb()
        ipcRenderer.on('console:clear', handler)
        return () => ipcRenderer.removeListener('console:clear', handler)
    },
    consoleMinimize: () => ipcRenderer.send('console:minimize'),
    consoleMaximize: () => ipcRenderer.send('console:maximize'),
    consolePrint: (m) => ipcRenderer.send('console:print', m),
    updateConsoleSettings: (s) => ipcRenderer.send('console:updateSettings', s),
    consoleClose: () => ipcRenderer.send('console:close'),

    onData: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('roblox:data', handler)
        return () => ipcRenderer.removeListener('roblox:data', handler)
    },

    onTask: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('task:update', handler)
        return () => ipcRenderer.removeListener('task:update', handler)
    },

    listPlugins: () => ipcRenderer.invoke('plugin:list'),
    openPluginsDir: () => ipcRenderer.invoke('plugin:openDir'),
    openThemesFolder: () => ipcRenderer.invoke('theme:openThemesFolder'),
    listCustomThemes: () => ipcRenderer.invoke('theme:listCustomThemes'),
    loadCustomTheme: (theme) => ipcRenderer.invoke('theme:loadCustomTheme', theme),

    editorOpen: (data) => ipcRenderer.invoke('editor:open', data),
    editorGetContent: () => ipcRenderer.invoke('editor:getContent'),
    editorUpdate: (data) => ipcRenderer.send('editor:update', data),
    editorExecute: () => ipcRenderer.send('editor:execute'),
    editorMinimize: () => ipcRenderer.send('editor:minimize'),
    editorMaximize: () => ipcRenderer.send('editor:maximize'),
    editorClose: () => ipcRenderer.send('editor:close'),
    onEditorUpdated: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('editor:updated', handler)
        return () => ipcRenderer.removeListener('editor:updated', handler)
    },
    onEditorExecuteTab: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('editor:executeTab', handler)
        return () => ipcRenderer.removeListener('editor:executeTab', handler)
    },
    onEditorPush: (cb) => {
        const handler = (_, data) => cb(data)
        ipcRenderer.on('editor:push', handler)
        return () => ipcRenderer.removeListener('editor:push', handler)
    },

}

if (process.contextIsolated) {
    contextBridge.exposeInMainWorld('electron', api)
} else {
    window.electron = api
}
