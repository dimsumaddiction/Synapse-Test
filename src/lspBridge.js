import * as monaco from '@monaco-editor/react';

let lspId = 1;
const cbs = {};
let openDocs = new Set();
let lspReady = false;

export function initLspBridge(electron) {
    if (!electron || !electron.startLsp) return;
    electron.startLsp();

    electron.onLspMessage((msg) => {
        if (msg.id && cbs[msg.id]) {
            cbs[msg.id](msg.result || null);
            delete cbs[msg.id];
        }
    });

    const request = (method, params) => new Promise(r => {
        const id = lspId++;
        cbs[id] = r;
        electron.sendLsp({ jsonrpc: "2.0", id, method, params });
    });

    const notify = (method, params) => electron.sendLsp({ jsonrpc: "2.0", method, params });

    request('initialize', {
        processId: null,
        rootUri: null,
        capabilities: {
            textDocument: {
                completion: { completionItem: { snippetSupport: true } },
                hover: { contentFormat: ['markdown'] },
                semanticTokens: { dynamicRegistration: true, formats: ['relative'], requests: { full: true } }
            }
        },
        initializationOptions: { environment: "roblox" }
    }).then(() => {
        notify('initialized', {});
        lspReady = true;
    });

    window._lspBridge = { request, notify, isReady: () => lspReady, openDocs };
}

export function syncMonacoModelWithLsp(model) {
    if (!window._lspBridge || !window._lspBridge.isReady()) return;
    const uri = model.uri.toString();
    const notify = window._lspBridge.notify;
    
    if (!window._lspBridge.openDocs.has(uri)) {
        notify('textDocument/didOpen', {
            textDocument: { uri, languageId: 'lua', version: 1, text: model.getValue() }
        });
        window._lspBridge.openDocs.add(uri);
    } else {
        notify('textDocument/didChange', {
            textDocument: { uri, version: Date.now() },
            contentChanges: [{ text: model.getValue() }]
        });
    }
}
