import './index.css'
import { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue, startTransition } from 'react'
import React from 'react'
import { Editor, loader } from '@monaco-editor/react'
import loaderScript from './loader.lua?raw'
import './styles/hollywood-base.css'
const logoWhite = './assets/logo_white.svg';
const loginBgMorning = './assets/loginbgs/morning.png';
const loginBgDay = './assets/loginbgs/day.png';
const loginBgEvening = './assets/loginbgs/evening.png';
const loginBgNight = './assets/loginbgs/night.png';
import 'iconify-icon';
import { applyTheme, applyCustomCssTheme, initLSP, getThemeSettings, getAvailableThemes, themeIdToDisplayName } from './themeloader'
import { setupMonacoProviders } from './monacoSetup'
import Console from "./Console";

const UISoundEngine = {
  cache: {},
  play(type) {
    try {
      const soundMap = {
        click:                'press',
        release:              'release',
        toggle:               'flipUp',
        'toggle-off':         'flipDown',
        notification:         'connection-incoming',
        'connection-on':      'connection-established',
        'connection-off':     'connection-lost',
        'target-lock':        'target-lock',
        'target-unlock':      'target-unlock',
        slide:                'slide',
        drop:                 'drop',
        adjust:               'adjust',
        'ramp-up':            'ramp-up',
        'ramp-down':          'ramp-down',
      };
      const file = soundMap[type] || soundMap['click'];
      const src = `./assets/${file}.mp3`;
      if (!this.cache[src]) {
        this.cache[src] = new Audio(src);
        this.cache[src].volume = 0.6;
      }
      const audio = this.cache[src];
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } catch(e) {}
  }
};

const CB = React.memo(function CB({ value, onChange }) {
  return (
    <div
      className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 rounded-full cursor-pointer border transition-colors duration-200 ease-in-out ${value ? 'on' : ''}`}
      onClick={() => onChange(!value)}
    >
      <div
        className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${value ? 'translate-x-6' : 'translate-x-1'}`}
      ></div>
    </div>
  )
})

const OptBtn = React.memo(function OptBtn({ active, onClick, icon, label }) {
  return (
    <button className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default ${active ? 'outline outline-2' : ''}`} onClick={onClick}>
      <iconify-icon icon={icon} className="flex items-center justify-center"></iconify-icon>
      <div className="hidden lg:flex">{label}</div>
    </button>
  )
})

const SliderInput = React.memo(function SliderInput({ min, max, value, onChange, step = 1, format }) {
  const [displayValue, setDisplayValue] = useState(value)
  useEffect(() => { setDisplayValue(value) }, [value])
  return (
    <div className="hw-slider flex items-center gap-1">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={displayValue}
        onChange={e => setDisplayValue(+e.target.value)}
        onPointerUp={e => onChange(+e.target.value)}
        onKeyUp={e => onChange(+e.target.value)}
      />
      <span>{format ? format(displayValue) : displayValue}</span>
    </div>
  )
})

const FileNode = React.memo(function FileNode({ name, path, isDir, onContextMenu, folderColors, search }) {
  const [open, setOpen] = useState(false)
  const [children, setChildren] = useState([])

  const toggle = async (force) => {
    if (!isDir) return
    if (!open || force === true) {
      if (force === false && open) return setOpen(false);
      
      const entries = await window.electron?.readDir(path)
      setChildren(entries || [])
    }
    setOpen(v => force !== undefined ? force : !v)
  }
  useEffect(() => {
    if (search && isDir && !open) {
        toggle(true);
    }
  }, [search, isDir]);

  const iconColor = isDir ? folderColors?.[path] : undefined;

  const filteredChildren = useMemo(() => {
    if (!search) return children;
    return children.filter(c => 
        c.name.toLowerCase().includes(search.toLowerCase()) || c.isDir
    );
  }, [children, search]);

  const isMatch = useMemo(() => {
      if (!search) return true;
      if (name.toLowerCase().includes(search.toLowerCase())) return true;
      if (isDir && filteredChildren.length > 0) return true;
      return false;
  }, [name, search, filteredChildren, isDir]);

  if (!isMatch && search) return null;

  return (
    <div className="node">
      <div>
        <div
          className="node-caption group flex items-center py-0.5 pl-1 opacity-70 hover:opacity-100 active:opacity-50 cursor-pointer"
          draggable
          onClick={() => toggle()}
          onContextMenu={(e) => { e.preventDefault(); onContextMenu({ x: e.clientX, y: e.clientY, path, isDir }) }}
        >
          {isDir ? (
            <iconify-icon icon="fluent:chevron-right-20-filled" className="flex items-center justify-center transition-all text-[0] opacity-0 group-hover:text-base group-hover:opacity-100" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}></iconify-icon>
          ) : (
            <iconify-icon icon="fluent:chevron-right-20-filled" className="flex items-center justify-center transition-all rotate-0 text-[0] opacity-0"></iconify-icon>
          )}
          <iconify-icon icon={isDir ? 'fluent:folder-20-filled' : 'fluent:document-20-filled'} className="flex items-center justify-center w-4 min-w-[1rem]" style={iconColor ? { color: iconColor } : (!isDir ? { color: 'rgb(96, 165, 250)' } : {})}></iconify-icon>
          <div className="ml-2 overflow-ellipsis whitespace-nowrap">
            {search ? (
                <span>
                    {name.split(new RegExp(`(${search})`, 'gi')).map((part, i) => 
                        part.toLowerCase() === search.toLowerCase() ? <span key={i} className="bg-blue-500/30 text-blue-200">{part}</span> : part
                    )}
                </span>
            ) : name}
          </div>
        </div>
      </div>
      {(open || search) && children.length > 0 && (
        <div className="children ml-2">
          {filteredChildren
            .sort((a, b) => (b.isDir - a.isDir) || a.name.localeCompare(b.name))
            .map(child => (
              <FileNode key={child.path} {...child} onContextMenu={onContextMenu} folderColors={folderColors} search={search} />
            ))}
        </div>
      )}
    </div>
  )
})

const DirTree = React.memo(function DirTree({ dirPath, onContextMenu, folderColors, search }) {
  const [open, setOpen] = useState(false)
  const [children, setChildren] = useState([])
  const name = dirPath.split(/[\\/]/).pop()

  const toggle = async (force) => {
    if ((!open || force === true) && (force !== false)) {
      const entries = await window.electron?.readDir(dirPath)
      setChildren(entries || [])
    }
    setOpen(v => force !== undefined ? force : !v)
  }

  useEffect(() => {
    if (search) {
      if (!open) toggle(true);
    }
  }, [search])

  const iconColor = folderColors?.[dirPath];

  const filteredChildren = useMemo(() => {
      if (!search) return children;
      
      return children.filter(c => 
          c.name.toLowerCase().includes(search.toLowerCase()) || c.isDir
      );
  }, [children, search]);
  
  const hasMatches = useMemo(() => {
     if (!search) return true;
     if (name.toLowerCase().includes(search.toLowerCase())) return true;
     return filteredChildren.length > 0;
  }, [name, search, filteredChildren]);

  if (!hasMatches && search) return null;

  return (
    <div className="node">
      <div>
        <div
          className="node-caption group flex items-center py-0.5 pl-1 opacity-70 hover:opacity-100 active:opacity-50 cursor-pointer"
          draggable
          onClick={() => toggle()}
          onContextMenu={(e) => { e.preventDefault(); onContextMenu({ x: e.clientX, y: e.clientY, path: dirPath, isDir: true }) }}
        >
          <iconify-icon icon="fluent:chevron-right-20-filled" className="flex items-center justify-center transition-all text-[0] opacity-0 group-hover:text-base group-hover:opacity-100" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}></iconify-icon>
          <iconify-icon icon="fluent:folder-link-20-filled" className="flex items-center justify-center w-4 min-w-[1rem]" style={iconColor ? { color: iconColor } : {}}></iconify-icon>
          <div className="ml-2 overflow-ellipsis whitespace-nowrap">
            {search ? (
                <span>
                    {name.split(new RegExp(`(${search})`, 'gi')).map((part, i) => 
                        part.toLowerCase() === search.toLowerCase() ? <span key={i} className="bg-yellow-500/30 text-yellow-200">{part}</span> : part
                    )}
                </span>
            ) : name}
          </div>
        </div>
      </div>
      {(open || search) && (
        <div className="children ml-2">
          {filteredChildren
            .sort((a, b) => (b.isDir - a.isDir) || a.name.localeCompare(b.name))
            .map(child => (
              <FileNode key={child.path} {...child} onContextMenu={onContextMenu} folderColors={folderColors} search={search} />
            ))}
        </div>
      )}
    </div>
  )
})

function SynapseAIKeyDialog({ onClose, onKeySaved }) {
  const [apiKey, setApiKey] = useState('');

  const handleOk = () => {
    if (apiKey.trim()) {
      localStorage.setItem('synapseai_key', apiKey);
      onKeySaved(); 

      onClose();
    }
  };

  const handleCancel = () => {
    onClose();
  };

   return (
    <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 z-50" style={{ position: 'fixed', inset: 0 }}>
      <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
        <div className="flex grow gap-4 p-4">
          <iconify-icon icon="fluent:key-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
          <div className="flex h-full flex-col gap-2">
            <div className="caption align-top text-xl font-bold">{t("ai-key-title", "SynapseAI Key")}</div>
            <div>
              Input your SynapseAI key below. You can get your free key at the{' '}
              <a 
                href="https://console.groq.com/keys" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-400 underline hover:text-blue-300"
              >
                Groq Console
              </a>.
            </div>
          </div>
        </div>
        <div className="mx-2 mb-2">
          <div className="hw-textbox rounded-md px-2 py-1">
            <div className="inner flex items-center gap-2">
              <input 
                className="w-full border-none bg-transparent text-inherit outline-none" 
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                autoFocus
              />
            </div>
          </div>
        </div>
        <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
          <div className="ml-auto flex gap-2">
            <button 
              className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-pointer hover:bg-gray-700"
              onClick={handleOk}
            >
              {t("dialog-ok", "Ok")}
            </button>
            <button 
              className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-pointer hover:bg-gray-700"
              onClick={handleCancel}
            >
              {t("dialog-cancel", "Cancel")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const SettingsRow = React.memo(function SettingsRow({ label, description, children, content, search }) {
  const matches = !search || 
    label.toLowerCase().includes(search.toLowerCase()) || 
    (description && description.toLowerCase().includes(search.toLowerCase()));

  if (search && !matches) return null;

  return (
    <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
      <div className="text flex flex-col">
        <div className="caption text-xs lg:text-base">{label}</div>
        <div className="description text-xs opacity-50">{description}</div>
      </div>
      <div className="ml-auto flex gap-1 lg:gap-4">
        {children || content}
      </div>
    </div>
  );
});

const TabItem = React.memo(function TabItem({ tab, isActive, compactTabs, isPinned, isAutoExecute, tabIcon, tabsLength, onActivate, onClose, onContextMenu }) {
  return (
    <div style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-insert' }}>
      <div
        className={`hw-editor-tab relative flex flex-col border-r transition-colors hover:opacity-100 ${isActive ? 'select' : ''} ${compactTabs ? 'min-w-0 p-0' : 'min-w-[10rem] max-w-xs p-0.5'}`}
        title={tab.title}
        onClick={onActivate}
        onContextMenu={onContextMenu}
      >
        <div className="colorspace absolute top-0 flex h-full w-full opacity-50"></div>
        <div className={`content z-10 flex items-center transition-opacity opacity-100 ${compactTabs ? 'p-0.5' : 'p-1'}`}>
          <div className="icons mr-2 flex gap-1 items-center">
            {isPinned && (
              <svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 12 12">
                <path fill="currentColor" d="M8.052 1.436a1.5 1.5 0 0 0-2.38.347L4.145 4.608l-2.33.928a.5.5 0 0 0-.169.818l1.647 1.647l-2.146 2.146l-.147.854l.854-.147L4 8.708l1.646 1.646a.5.5 0 0 0 .818-.168l.933-2.332l2.821-1.526a1.5 1.5 0 0 0 .347-2.38z"/>
              </svg>
            )}
            <iconify-icon icon="fluent:text-asterisk-20-filled" className="flex items-center justify-center"></iconify-icon>
            {isAutoExecute && <iconify-icon icon="ic:sharp-settings" className="flex items-center justify-center"></iconify-icon>}
            <iconify-icon icon="mdi:omega" className="flex items-center justify-center"></iconify-icon>
            {tabIcon && <iconify-icon icon={tabIcon} className="flex items-center justify-center"></iconify-icon>}
          </div>
          <div className="caption overflow-hidden overflow-ellipsis whitespace-nowrap text-sm">{tab.title}</div>
          <div
            className={`close ml-auto flex h-full items-center justify-center rounded transition hover:bg-white/10 active:opacity-50 ${tabsLength <= 1 ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
            onClick={e => { e.stopPropagation(); onClose() }}
          >
            <iconify-icon icon="fluent:dismiss-20-filled" className="flex items-center justify-center undefined"></iconify-icon>
          </div>
        </div>
      </div>
    </div>
  )
})

function App() {
  const dataModelTreeRef = useRef(null)
  const apiClassesRef = useRef(null)

  useEffect(() => {
    fetch('/api-min.json').then(r => r.json()).then(data => {
      apiClassesRef.current = data;
    }).catch(e => console.error("Failed to load generic Roblox API mapping:", e));
  }, [])

  useEffect(() => {
    const cleanupProviders = setupMonacoProviders({
      getDataTree: () => dataModelTreeRef.current,
      getApiClasses: () => apiClassesRef.current,
    })

    // legacy inline block kept for reference — now handled by monacoSetup.js
    if (false) {
    let formattingProvider = null;
    let completionProvider = null;
    let semanticProvider = null;

    loader.init().then(monaco => {
      try {
        formattingProvider = monaco.languages.registerDocumentFormattingEditProvider('lua', {
          provideDocumentFormattingEdits: (model) => {
            const lines = model.getLinesContent();
            const edits = [];
            let indentLevel = 0;
            const indentChar = '\t'; 

            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              const trimmed = line.trim();
              
              if (trimmed.length === 0) continue; 

              if (/^(end|until|else|elseif|\}|\))/.test(trimmed)) {
                 indentLevel = Math.max(0, indentLevel - 1);
              }

              const newIndent = indentChar.repeat(indentLevel);
              const currentIndentMatch = line.match(/^\s*/);
              const currentIndent = currentIndentMatch ? currentIndentMatch[0] : '';
              
              if (currentIndent !== newIndent) {
                edits.push({
                  range: new monaco.Range(i + 1, 1, i + 1, currentIndent.length + 1),
                  text: newIndent
                });
              }

              const isBlockStart = /\b(then|do|repeat)\b\s*(--.*)?$/.test(trimmed) || 
                                   /(\{|\()\s*(--.*)?$/.test(trimmed) ||
                                   /\bfunction\b/.test(trimmed);
              
              const isInline = /\bend\b\s*(--.*)?$/.test(trimmed) || /\}\s*(--.*)?$/.test(trimmed);

              if (isBlockStart && !isInline) {
                 indentLevel++;
              } else if (/^(else|elseif)\b/.test(trimmed)) {
                 indentLevel++;
              }
            }
            return edits;
          }
        });
        
        completionProvider = monaco.languages.registerCompletionItemProvider('lua', {
          triggerCharacters: ['.', ':', '"', "'"],
          provideCompletionItems: (model, position) => {
            const line = model.getValueInRange({
              startLineNumber: position.lineNumber,
              startColumn: 1,
              endLineNumber: position.lineNumber,
              endColumn: position.column
            });

            
            
            const regex = /(?:game|workspace)[.:]([a-zA-Z0-9_.:]*)$/i;
            const match = line.match(regex);
            
            if (!match) return; 
            
            let tree = dataModelTreeRef.current;
            
            if (!tree || typeof tree !== 'object' || Object.keys(tree).length === 0) {
               tree = {
                  Workspace: { _type: "Instance", _className: "Workspace" },
                  Players: { _type: "Instance", _className: "Players" },
                  Lighting: { _type: "Instance", _className: "Lighting" },
                  ReplicatedStorage: { _type: "Instance", _className: "ReplicatedStorage" },
                  CoreGui: { _type: "Instance", _className: "CoreGui" },
                  HttpService: { _type: "Instance", _className: "HttpService" },
                  RunService: { _type: "Instance", _className: "RunService" }
               };
            }
            
            
            if (!tree.GetService) tree.GetService = { _type: "Method" };
            if (!tree.GetChildren) tree.GetChildren = { _type: "Method" };
            if (!tree.FindFirstChild) tree.FindFirstChild = { _type: "Method" };

            let current = tree;
            
            const textToLower = line.toLowerCase();
            const isWorkspace = textToLower.match(/(^|\s)workspace[.:]/);
            if (isWorkspace && !textToLower.match(/(^|\s)game\.workspace[.:]/)) {
               current = tree["Workspace"] || tree["workspace"] || current;
            }

            const path = match[1]; 
            if (typeof path === "string") {
              const parts = path.split(/[.:]/);
              parts.pop(); 
              for (const p of parts) {
                 if (current && current[p] && typeof current[p] === 'object') {
                   current = current[p];
                 } else if (current && current.Children) {
                   const child = current.Children.find(c => c.Name === p);
                   if (child) current = child;
                   else { current = null; break; }
                 } else {
                   current = null;
                   break; 
                 }
              }
            }

            if (!current || typeof current !== 'object') return; 
            
            
            if (current._type === "Instance" || current._className || (current && typeof current === 'object')) {
                const apiClasses = apiClassesRef.current;
                if (apiClasses && current._className) {
                    let className = current._className;
                    
                    let depth = 0;
                    while (className && apiClasses[className] && depth < 20) {
                        depth++;
                        const classData = apiClasses[className];
                        if (classData.Members) {
                            classData.Members.forEach(m => {
                                if (current[m.Name]) return;
                                if (m.MemberType === "Function" || m.MemberType === "Event") {
                                    current[m.Name] = { _type: "Method" };
                                } else if (m.MemberType === "Property") {
                                    current[m.Name] = { _type: "Property", _valueType: m.ValueType || "any" };
                                }
                            });
                        }
                        className = classData.Superclass;
                    }
                } else {
                    const methods = ["GetService", "FindFirstChild", "WaitForChild", "Destroy", "GetChildren", "GetDescendants", "Clone", "ClearAllChildren", "IsA", "FindFirstChildWhichIsA", "FindFirstChildOfClass"];
                    methods.forEach(m => {
                        if (!current[m]) current[m] = { _type: "Method" };
                    });
                    const props = ["Name", "Parent", "ClassName", "Archivable"];
                    props.forEach(p => {
                        if (!current[p]) current[p] = { _type: "Property", _valueType: "any" };
                    });
                }
            }

            const keys = current.Children 
               ? current.Children.map(c => c.Name || "Unknown") 
               : (Array.isArray(current) ? [] : Object.keys(current).filter(k => !k.startsWith('_') && current[k] !== null && typeof current[k] === 'object'));
            
            if (keys.length === 0) return { suggestions: [] }; 

            const isMethodTrigger = typeof path === "string" && path.includes(':') && !path.split(':').pop().includes('.');

            const word = model.getWordUntilPosition(position);
            const range = {
                startLineNumber: position.lineNumber,
                endLineNumber: position.lineNumber,
                startColumn: word.startColumn,
                endColumn: word.endColumn
            };

            const suggestions = keys.map((key) => {
              if (typeof key !== 'string' || key.trim() === '') return null;
              const insertText = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ? key : `["${key}"]`;
              const itemInfo = current[key];
              const isProp = itemInfo && itemInfo._type === "Property";
              const isMethod = itemInfo && itemInfo._type === "Method";
              
              let detailType = `Instance<${itemInfo && itemInfo._className ? itemInfo._className : "Unknown"}>`;
              let kind = monaco.languages.CompletionItemKind.Class;
              
              if (isProp) {
                  detailType = `Property<${itemInfo._valueType || "any"}>`;
                  kind = monaco.languages.CompletionItemKind.Property;
              } else if (isMethod) {
                  detailType = `Method<Instance>`;
                  kind = monaco.languages.CompletionItemKind.Method;
              }

              if (isMethodTrigger && !isMethod) return null;

              return {
                label: key,
                kind: kind,
                insertText: insertText,
                detail: detailType,
                range: range 
              };
            }).filter(Boolean);
            
            return {
              suggestions: suggestions,
              incomplete: false
            };
          }
        });

        semanticProvider = monaco.languages.registerDocumentSemanticTokensProvider('lua', {
          getLegend: function() {
            return {
              tokenTypes: ['namespace', 'class', 'property', 'method', 'variable', 'function', 'keyword'],
              tokenModifiers: []
            };
          },
          provideDocumentSemanticTokens: function(model, lastResultId, token) {
            const lines = model.getLinesContent();
            const data = [];
            let prevLine = 0;
            let prevChar = 0;

            const apiClasses = apiClassesRef.current || {};
            const robloxGlobals = new Set(['game', 'workspace', 'script', 'plugin', 'shared', '_G']);
            const robloxServices = new Set(["Workspace", "Players", "Lighting", "ReplicatedStorage", "ReplicatedFirst", "CoreGui", "HttpService", "RunService"]);

            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              let commentIdx = line.indexOf('--');
              let codePart = commentIdx !== -1 ? line.substring(0, commentIdx) : line;
              let cleanCode = codePart.replace(/(["'])(?:(?=(\?))\2.)*?\1/g, match => ' '.repeat(match.length));
              
              const regex = /[a-zA-Z_]\w*/g;
              let match;
              while ((match = regex.exec(cleanCode)) !== null) {
                const word = match[0];
                let tokenType = -1;
                
                const before = cleanCode.substring(0, match.index).trimEnd();
                const lastChar = before.slice(-1);

                if (lastChar === ':') {
                    tokenType = 3;
                } else if (lastChar === '.') {
                    tokenType = 2;
                } else if (robloxGlobals.has(word)) {
                    tokenType = 6;
                } else if (robloxServices.has(word) || apiClasses[word]) {
                    tokenType = 1;
                }

                if (tokenType !== -1) {
                  const deltaLine = i - prevLine;
                  const deltaChar = deltaLine === 0 ? match.index - prevChar : match.index;
                  data.push(deltaLine, deltaChar, word.length, tokenType, 0);
                  prevLine = i;
                  prevChar = match.index;
                }
              }
            }
            return { data: new Uint32Array(data) };
          },
          releaseDocumentSemanticTokens: function(resultId) {}
        });
      } catch (e) {
        
      }
    });

    return () => {
      if (formattingProvider) formattingProvider.dispose();
      if (completionProvider) completionProvider.dispose();
      if (semanticProvider) semanticProvider.dispose();
    };
    } // end if(false)

    return cleanupProviders
  }, []);

  const [showAiError, setShowAiError] = useState(false)

  const [msConnected, setMsConnected] = useState(false)
  const [msConnecting, setMsConnecting] = useState(false)
  const [msError, setMsError] = useState(null)
  const [msPid, setMsPid] = useState(null)
  const [injectionEnabled, setInjectionEnabled] = useState(true) 

  const [dataModelSync, setDataModelSync] = useState(false)

  const [tasks, setTasks] = useState([]) 

  const taskIdRef = useRef(0)

  const addTask = (label) => {
    const id = ++taskIdRef.current
    setTasks(prev => [...prev, { id, label, status: 'running' }])
    return id
  }
  const updateTask = (id, label, status) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, label, status } : t))

    if (status === 'done' || status === 'error') {
      setTimeout(() => setTasks(prev => prev.filter(t => t.id !== id)), 2000)
    }
  }

  const msAttachingRef = useRef(false) 

  const scanIntervalRef = useRef(null)
  const lastScanFailRef = useRef(false)  

  const lastTypedAtRef = useRef(0)
  const dataModelSyncRef = useRef(dataModelSync)
  const isProgrammaticEditRef = useRef(false)

  useEffect(() => { 
    dataModelSyncRef.current = dataModelSync 

    const script = `
${loaderScript}
if getgenv().SynapseUILoader then
    getgenv().SynapseUILoader({
        dataModelSync = ${dataModelSync}
    })
end`

    if (msConnected) {
      window.electron?.msExecute?.(script)
    }
  }, [dataModelSync, msConnected])

  const instMiscEnableAutoExecuteRef = useRef(false);
  
  if (!instMiscEnableAutoExecuteRef.current) {
    try {
      const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}')
      if (s.instMiscEnableAutoExecute) instMiscEnableAutoExecuteRef.current = true;
    } catch {}
  }

  useEffect(() => {
    if (!msConnected) return

    const autoexecScript = `
${loaderScript}
if getgenv().SynapseUILoader then
    getgenv().SynapseUILoader({})
end`
    window.electron?.msExecute?.(autoexecScript)

    
    if (instMiscEnableAutoExecuteRef.current && window.electron?.msGetAutoexec) {
      window.electron.msGetAutoexec().then(scripts => {
        if (!scripts || scripts.length === 0) return
        scripts.forEach(s => {
          if (s.content) {
            const wrappedScript = `task.spawn(function() pcall(function() \n${s.content}\n end) end)`
            window.electron?.msExecute?.(wrappedScript)
          }
        })
      }).catch(err => console.warn("Failed to load autoexec:", err))
    }
  }, [msConnected])

  useEffect(() => {
    if (!window.electron?.onData) return
    const unlisten = window.electron.onData((data) => {
      if (!dataModelSyncRef.current) return
      
      try {
        const payload = typeof data === 'string' ? JSON.parse(data) : data.body || data
        dataModelTreeRef.current = payload
        console.log("Receiving Roblox DataModel Sync:", payload)
      } catch (err) {
        console.warn("Failed to parse incoming DataModel object:", err)
      }
    })
    return unlisten
  }, [])


  const [msNotFound, setMsNotFound] = useState(false)

  const msAttach = async () => {
    if (msAttachingRef.current || msConnected || !injectionEnabled) return
    msAttachingRef.current = true
    startTransition(() => { setMsConnecting(true); setMsError(null) })

    try {
      let instances = []
      try { instances = await window.electron?.msScan?.() ?? [] } catch {}
      const portsToTry = instances.length > 0
        ? instances.map(i => i.port)
        : Array.from({ length: 10 }, (_, i) => 5553 + i)

      let result = null
      for (const port of portsToTry) {
        try {
          result = await window.electron.msAttach(port)
          if (result) break
        } catch {  }
      }

      if (!result) {
        startTransition(() => setMsNotFound(true))
        return
      }

      const taskId = addTask('Injecting into Roblox...')
      startTransition(() => { setMsNotFound(false); setMsConnected(true); setMsPid(result.pid ?? null) })
      updateTask(taskId, result.pid ? `Attached to PID ${result.pid}` : 'Injected successfully!', 'done')
      if (enableSoundsRef.current) UISoundEngine.play('connection-on')
    } catch {
    } finally {
      startTransition(() => setMsConnecting(false))
      msAttachingRef.current = false
    }
  }

  const toggleInjection = () => {
    if (injectionEnabled) {
      if (msConnected) {
        msDetach()
      }
      setMsNotFound(false)
      setInjectionEnabled(false)
    } else {
      setMsNotFound(false)
      setInjectionEnabled(true)
    }
  }

  const msDetach = async () => {
    msDetachingRef.current = true
    await window.electron?.msDetach?.()
    setMsConnected(false)
    setMsPid(null)
  }

  const msExecuteScript = (script) => {
    if (!msConnected) return
    window.electron?.msExecute?.(script)
  }

  const executePath = (path) => {
    if (!path) return
    const nodefs = window.require?.('fs')
    const nodepath = window.require?.('path')
    if (!nodefs) return
    let script = nodefs.readFileSync(path, 'utf-8')
    if (contextualExecutionRef.current && nodepath) {
      const dir = nodepath.dirname(path).replace(/\\/g, '/')
      script = '-- [contextual execution: ' + dir + ']\nlocal __synapse_cwd = "' + dir + '"\n' + script
    }
    msExecuteScript(script)
  }

  const executeTab = (tabId) => {
    let script = getTabContent(tabId)
    const tab = tabsRef.current.find(t => t.id === tabId)
    if (tab?.filePath && contextualExecutionRef.current) {
      const nodepath = window.require?.('path')
      if (nodepath) {
        const dir = nodepath.dirname(tab.filePath).replace(/\\/g, '/')
        script = '-- [contextual execution: ' + dir + ']\nlocal __synapse_cwd = "' + dir + '"\n' + script
      }
    }
    msExecuteScript(script)
  }

  const [activePage, setActivePage] = useState('editor');
  const [showLanguageSidebar, setShowLanguageSidebar] = useState(false);
  const [showHamburgerSidebar, setShowHamburgerSidebar] = useState(false);
const [currentLanguage, setCurrentLanguage] = useState(() => localStorage.getItem('synapse_language') || 'english');
  const [translations, setTranslations] = useState({});

  useEffect(() => {
    fetch('/lang/' + currentLanguage + '.json')
      .then(res => res.json())
      .then(data => {
        if (data.translation) {
          setTranslations(data.translation);
        }
      })
      .catch(console.error);
  }, [currentLanguage]);

  const t = useCallback((key, fallback) => translations[key] || fallback || key, [translations]);
  const [selectedTheme, setSelectedTheme] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('synapse_settings') || '{}')
      if (saved.selectedTheme) return saved.selectedTheme;
      
      
      const legacy = localStorage.getItem('selectedTheme');
      if (legacy) return legacy;
      
      return 'Hollywood Classic'
    } catch {
      return 'Hollywood Classic'
    }
  })
  const [showTestDialog, setShowTestDialog] = useState(false)
  const [showDialog, setShowDialog] = useState(true)
  const [showChangelog, setShowChangelog] = useState(false)
  const [changelogTab, setChangelogTab] = useState('changelog')
  const [gatewayVisible, setGatewayVisible] = useState(true)
  const [tabs, setTabs] = useState(() => {
    try {
      const savedTabs = localStorage.getItem('synapse_tabs');
      if (savedTabs) return JSON.parse(savedTabs);

      const savedSettings = JSON.parse(localStorage.getItem('synapse_settings') || '{}');
      const defaultContent = savedSettings.defaultTabContent || '';
       return [{ id: 1, title: 'Untitled tab', content: defaultContent }];
    } catch {
       return [{ id: 1, title: 'Untitled tab', content: '' }];
    }
  })
  const [activeTab, setActiveTab] = useState(1)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const [folderColors, setFolderColors] = useState(() => {
    try {
      const saved = localStorage.getItem('synapse_folderColors');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('synapse_folderColors', JSON.stringify(folderColors));
  }, [folderColors]);

  const [accentDialogDetails, setAccentDialogDetails] = useState(null)
  const [enablePlugins, setEnablePlugins] = useState(() => { try { return JSON.parse(localStorage.getItem('enablePlugins') || 'false') } catch { return false } })
  const [showPluginWarning, setShowPluginWarning] = useState(false)
  const [plugins, setPlugins] = useState([])
  const [pluginEnabled, setPluginEnabled] = useState(() => { try { return JSON.parse(localStorage.getItem('pluginEnabled') || '{}') } catch { return {} } })
  const [pluginOptions, setPluginOptions] = useState(() => { try { return JSON.parse(localStorage.getItem('pluginOptions') || '{}') } catch { return {} } })

  const [showThemeOverride, setShowThemeOverride] = useState(false)
  const [pendingThemeSettings, setPendingThemeSettings] = useState(null)

  const [contextMenu, setContextMenu] = useState(null)
  const [tabContextMenu, setTabContextMenu] = useState(null)
  const [targetContextMenu, setTargetContextMenu] = useState(null)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [setIconOpen, setSetIconOpen] = useState(false)

  const closeAllContextMenus = () => {
    setContextMenu(null)
    setTabContextMenu(null)
    setTargetContextMenu(null)
    setCustomizeOpen(false)
    setSetIconOpen(false)
  }

  const adjustMenuPos = useCallback((x, y, estW = 200, estH = 260) => {
    const scale = interfaceScaleRef.current / 100
    const ax = x / scale
    const ay = y / scale
    const vw = window.innerWidth / scale
    const vh = window.innerHeight / scale
    return { x: Math.min(ax, vw - estW), y: Math.min(ay, vh - estH) }
  }, [])

  const openContextMenu       = useCallback(({ x, y, ...rest }) => { setContextMenu(null); setTabContextMenu(null); setTargetContextMenu(null); setCustomizeOpen(false); setSetIconOpen(false); setContextMenu({ ...adjustMenuPos(x, y, 200, 230), ...rest }) }, [adjustMenuPos])
  const openTabContextMenu    = useCallback(({ x, y, ...rest }) => { setContextMenu(null); setTabContextMenu(null); setTargetContextMenu(null); setCustomizeOpen(false); setSetIconOpen(false); setTabContextMenu({ ...adjustMenuPos(x, y, 200, 260), ...rest }) }, [adjustMenuPos])
  const openTargetContextMenu = useCallback(({ x, y, ...rest }) => { setContextMenu(null); setTabContextMenu(null); setTargetContextMenu(null); setCustomizeOpen(false); setSetIconOpen(false); setTargetContextMenu({ ...adjustMenuPos(x, y, 200, 160) }) }, [adjustMenuPos])

  const [loginErrorMenu, setloginErrorMenu] = useState(null) 

  const [pendingBookmark, setPendingBookmark] = useState(null) 

  const [bookmarks, setBookmarks] = useState(() => {
    try { return JSON.parse(localStorage.getItem('synapse_bookmarks') || '[]') } catch { return [] }
  })
  const [showConsole, setShowConsole] = useState(false);

  useEffect(() => { localStorage.setItem('synapse_bookmarks', JSON.stringify(bookmarks)) }, [bookmarks])

  const [fsOpen, setFsOpen] = useState(true)
  const [bookmarksOpen, setBookmarksOpen] = useState(true)
  const [showAddBookmark, setShowAddBookmark] = useState(false)
  const bookmarkInputRef = useRef(null)
  const [gistsOpen, setGistsOpen] = useState(true)
  const [showAiSettings, setShowAiSettings] = useState(false)

  const [aiView, setAiView] = useState('menu')          

  const [hasOpenAIKey, setHasOpenAIKey] = useState(() => !!localStorage.getItem('synapseai_key'))
  const [aiModelDropdownOpen, setAiModelDropdownOpen] = useState(false)
  const [showSynapseKeyDialog, setShowSynapseKeyDialog] = useState(false)
  const [aiMessages, setAiMessages] = useState([])      


  const [aiLoading, setAiLoading] = useState(false)

  const sidebarRef = useRef(null)
  const aiPanelRef = useRef(null)
  const editorsRef = useRef({})
  const modelsRef = useRef({})
  const activeTabRef = useRef(activeTab)
  const isMounted = useRef(false)
  const interfaceScaleRef = useRef(100)

  const aiInputRef = useRef(null)
  const aiStreamBufRef = useRef('')

  const [sidebarWidth, setSidebarWidth] = useState(300)
  const [aiPanelWidth, setAiPanelWidth] = useState(300)
  const [aiPanelOpen, setAiPanelOpen] = useState(false)
  const [sidebarPos, setSidebarPos] = useState(1) 
  const [aiStreamToEditor, setAiStreamToEditor] = useState(false)

  const getTabContent = (tabId) => modelsRef.current[tabId]?.getValue() ?? ''

  const appendToEditor = (token, tabId) => {
    const model = modelsRef.current[tabId]
    const editor = editorsRef.current[tabId]
    if (!model || !editor) return
    const lineCount = model.getLineCount()
    const col = model.getLineMaxColumn(lineCount)
    editor.executeEdits('synapseai', [{
      range: { startLineNumber: lineCount, startColumn: col, endLineNumber: lineCount, endColumn: col },
      text: token,
      forceMoveMarkers: true,
    }])
    const newLineCount = model.getLineCount()
    const newCol = model.getLineMaxColumn(newLineCount)
    editor.setPosition({ lineNumber: newLineCount, column: newCol })
    editor.revealLine(newLineCount)
  }

  const insertTokenAtCursor = (token, tabId) => {
    const editor = editorsRef.current[tabId]
    if (!editor) return
    const selection = editor.getSelection()
    editor.executeEdits('synapseai', [{ range: selection, text: token, forceMoveMarkers: true }])
    
    const endPos = editor.getPosition()
    editor.revealPosition(endPos)
  }


  const groqStream = async (messages, onToken) => {
    const key = localStorage.getItem('synapseai_key')
    if (!key) { setShowSynapseKeyDialog(true); return null }
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages, stream: true })
    })
    if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 429) {
      setShowAiError(true); return null
    }
    if (!res.ok) throw new Error(`API error ${res.status}`)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let leftover = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = leftover + decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      leftover = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (data === '[DONE]') continue
        try {
          const token = JSON.parse(data).choices?.[0]?.delta?.content ?? ''
          if (token) onToken(token)
        } catch {  }
      }
    }
  }

  const aiMessagesRef = useRef([])

  const setAiMessagesSynced = (val) => {
    const resolved = typeof val === 'function' ? val(aiMessagesRef.current) : val
    aiMessagesRef.current = resolved
    setAiMessages(resolved)
  }

  const parseMessage = (content) => {
    const segments = []
    const regex = /```(\w*)\n?([\s\S]*?)```/g
    let last = 0, match
    while ((match = regex.exec(content)) !== null) {
      if (match.index > last) segments.push({ type: 'text', content: content.slice(last, match.index) })
      segments.push({ type: 'code', lang: match[1] || 'lua', content: match[2] })
      last = match.index + match[0].length
    }
    if (last < content.length) segments.push({ type: 'text', content: content.slice(last) })
    return segments
  }

  const parsedAiMessages = useMemo(() => aiMessages.map(msg => ({ ...msg, segments: parseMessage(msg.content) })), [aiMessages])

  const applyCodeToEditor = (code) => {
    const tabId = activeTabRef.current
    const model = modelsRef.current[tabId]
    const editor = editorsRef.current[tabId]
    if (!model || !editor) return
    editor.executeEdits('synapseai', [{ range: model.getFullModelRange(), text: code, forceMoveMarkers: true }])
    editor.setPosition({ lineNumber: 1, column: 1 })
    editor.focus()
  }

  const insertCodeAtCursor = (code) => {
    const tabId = activeTabRef.current
    const editor = editorsRef.current[tabId]
    if (!editor) return

    const selection = editor.getSelection()
    const op = {
      range: selection,
      text: code,
      forceMoveMarkers: true
    }
    editor.executeEdits('synapseai', [op])
    editor.focus()
  }

  const copyCodeToClipboard = (code) => {
    navigator.clipboard.writeText(code)
  }

  const sendAiMessage = async () => {
    const text = aiInputRef.current?.value?.trim() ?? ''
    if (!text || aiLoading) return

    const tabId = activeTabRef.current
    const editorCode = getTabContent(tabId)
    const editor = editorsRef.current[tabId]
    const selection = editor?.getSelection()
    const selectedText = selection && !selection.isEmpty() ? editor.getModel().getValueInRange(selection) : ''
    
    
    let contextNote = ''
    if (selectedText) {
      contextNote = `\n\n[User Selected Code to Modify]:\n\`\`\`lua\n${selectedText}\n\`\`\`\n\n[Full File Context (for reference references)]:\n\`\`\`lua\n${editorCode.slice(0, 2000)}\n\`\`\``
    } else {
      contextNote = editorCode.trim() 
        ? `\n\n[Current Active File Context]:\n\`\`\`lua\n${editorCode.slice(0, 3000)}${editorCode.length > 3000 ? '\n... (truncated)' : ''}\n\`\`\``
        : ''
    }

    let systemPrompt
    if (aiStreamToEditor) {
      if (selectedText) {
        systemPrompt = `You are a code refactoring engine. Replace the SELECTED code based on the user's request.
Output ONLY the replacement code. Do NOT output markdown backticks. Do NOT output conversational text.
Your output will directly replace the user's selection.` 
      } else {
        systemPrompt = `You are a code completion engine. Continue the code or insert new code at the cursor.
Output ONLY valid Lua code (or comments). Do NOT output markdown backticks. Do NOT include conversational text.`
      }
      systemPrompt += `\n${contextNote}`
    } else {
      systemPrompt = `You are SynapseAI, an intelligent coding companion for hollywood (Roblox Lua). 
Your task is to help the user write, debug, and optimize their scripts.

GUIDELINES:
- Provide concise, direct answers.
- When generating code, use \`\`\`lua blocks.
- If the user asks for a modification, show ONLY the modified parts or functions unless a full rewrite is requested.
- Do NOT repeat the user's existing code verbatim unless necessary for explanation.
- Assume the user is familiar with Lua but needs help with logic or hollywood specific APIs.

${contextNote}`
    }

    const snapshot = [...aiMessagesRef.current, { role: 'user', content: text }]
    setAiMessagesSynced([...snapshot, { role: 'assistant', content: '' }])
    if (aiInputRef.current) aiInputRef.current.value = ''
    setAiLoading(true)
    aiStreamBufRef.current = ''
    
    
    let backtickBuffer = ''
    let isStartOfStream = true

    let rafId = null
    try {
      await groqStream(
        [{ role: 'system', content: systemPrompt }, ...snapshot.map(m => ({ role: m.role, content: m.content }))],
        (token) => {
          
          if (aiStreamToEditor) {
            let processedToken = token
            
            
            if (isStartOfStream) {
               backtickBuffer += token
               const trimmed = backtickBuffer.trimStart()
               
               
               if (trimmed.startsWith('`')) {
                  const newlineIndex = backtickBuffer.indexOf('\n')
                  
                  if (newlineIndex !== -1) {
                     
                     
                     if (/^```\w*\n?$/.test(backtickBuffer.slice(0, newlineIndex + 1).trim())) {
                        
                        
                        processedToken = backtickBuffer.slice(newlineIndex + 1)
                     } else {
                        
                        processedToken = backtickBuffer
                     }
                     backtickBuffer = ''
                     isStartOfStream = false 
                  } else if (backtickBuffer.length > 25) { 
                     
                     processedToken = backtickBuffer
                     backtickBuffer = ''
                     isStartOfStream = false
                  } else {
                     
                     return 
                  }
               } else {
                 
                 processedToken = backtickBuffer
                 backtickBuffer = ''
                 isStartOfStream = false
               }
            }
            
            if (processedToken) {
               insertTokenAtCursor(processedToken, activeTabRef.current)
            }
          }

          aiStreamBufRef.current += token

          if (rafId) return
          rafId = requestAnimationFrame(() => {
            rafId = null
            const buf = aiStreamBufRef.current
            startTransition(() => {
              setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: buf }; return u })
            })
          })
        }
      )
      if (rafId) cancelAnimationFrame(rafId)
      const finalBuf = aiStreamBufRef.current
      startTransition(() => {
        setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: finalBuf }; return u })
      })
    } catch (err) {
      startTransition(() => {
        setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: `Error: ${err.message}` }; return u })
      })
    } finally {
      setAiLoading(false)
    }
  }

  const explainCode = async () => {
    const tabId = activeTabRef.current
    const code = getTabContent(tabId)
    if (!code.trim() || aiLoading) return
    setAiLoading(true)
    
    
    const model = modelsRef.current[tabId]
    const editor = editorsRef.current[tabId]
    if (model && editor) {
      editor.pushUndoStop() 
      editor.executeEdits('synapseai', [{ range: model.getFullModelRange(), text: '', forceMoveMarkers: true }])
      editor.setPosition({ lineNumber: 1, column: 1 })
    }

    const truncated = code.slice(0, 8000)
    const prompt = `Rewrite the following Lua script, adding helpful comments to explain the logic. Return ONLY the raw rewritten code (no markdown, no conversational text):\n\n${truncated}`
    const snapshot = [...aiMessagesRef.current, { role: 'user', content: "Add comments to my code." }]
    setAiMessagesSynced([...snapshot, { role: 'assistant', content: 'Adding comments...' }])
    
    aiStreamBufRef.current = ''
    let rafId = null
    try {
      await groqStream(
        [{ role: 'system', content: 'You are SynapseAI. Rewrite the code with comments. Output ONLY valid raw Lua code. No markdown.' }, { role: 'user', content: prompt }],
        (token) => {
          appendToEditor(token, tabId)
          aiStreamBufRef.current += token
          if (rafId) return
          rafId = requestAnimationFrame(() => {
            rafId = null
            startTransition(() => {
              setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: "Rewriting code with comments..." }; return u })
            })
          })
        }
      )
      if (rafId) cancelAnimationFrame(rafId)
      startTransition(() => {
        setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: "Done adding comments." }; return u })
      })
    } catch (err) {
      startTransition(() => {
        setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: `Error: ${err.message}` }; return u })
      })
      
    } finally {
      setAiLoading(false)
    }
  }

  const renameVariables = async () => {
    const tabId = activeTabRef.current
    const code = getTabContent(tabId)
    if (!code.trim() || aiLoading) return
    setAiLoading(true)

    const model = modelsRef.current[tabId]
    const editor = editorsRef.current[tabId]

    if (model && editor) {
      editor.executeEdits('synapseai', [{ range: model.getFullModelRange(), text: '', forceMoveMarkers: true }])
      editor.setPosition({ lineNumber: 1, column: 1 })
    }
    const prompt = `Rewrite the following Lua code with all variables renamed to clear, descriptive names. Return ONLY the raw rewritten code — no markdown fences, no explanation, nothing else:\n\n${code}`
    const snapshot = [...aiMessagesRef.current, { role: 'user', content: prompt }]
    setAiMessagesSynced([...snapshot, { role: 'assistant', content: '' }])
    aiStreamBufRef.current = ''
    let rafId = null
    try {
      await groqStream(
        [{ role: 'system', content: 'You are SynapseAI. When rewriting code, output ONLY the raw code. No markdown. No explanation.' }, ...snapshot],
        (token) => {

          appendToEditor(token, tabId)
          aiStreamBufRef.current += token
          if (rafId) return
          rafId = requestAnimationFrame(() => {
            rafId = null
            const buf = aiStreamBufRef.current
            setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: buf }; return u })
          })
        }
      )
      if (rafId) cancelAnimationFrame(rafId)
      const finalBuf = aiStreamBufRef.current
      setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: finalBuf }; return u })
    } catch (err) {
      setAiMessagesSynced(prev => { const u = [...prev]; u[u.length - 1] = { role: 'assistant', content: `Error: ${err.message}` }; return u })
    } finally {
      setAiLoading(false)
    }
  }

  const [directories, setDirectories] = useState([])
  const [fileSearch, setFileSearch] = useState('')
  const deferredFileSearch = useDeferredValue(fileSearch)
  const [selectedDir, setSelectedDir] = useState(null)
  const [activeSettingsSection, setActiveSettingsSection] = useState('appsettings')
  const [settingsSearch, setSettingsSearch] = useState('')
  const deferredSettingsSearch = useDeferredValue(settingsSearch)
  const settingsPagesRef = useRef(null)

  const settingsScrollRafRef = useRef(null)
  const handleSettingsScroll = useCallback(() => {
    if (settingsScrollRafRef.current) return
    settingsScrollRafRef.current = requestAnimationFrame(() => {
      settingsScrollRafRef.current = null
      if (!settingsPagesRef.current) return
      const scrollPos = settingsPagesRef.current.scrollTop + 100
      const sections = ['appsettings', 'settings-category-editor', 'settings-category-console', 'settings-category-interface', 'settings-category-misc', 'settings-category-explorer', 'settings-category-integrations', 'settings-category-debug']
      for (const section of sections) {
        const el = document.getElementById(section)
        if (el && el.offsetTop <= scrollPos && (el.offsetTop + el.offsetHeight) > scrollPos) {
          setActiveSettingsSection(section)
          break
        }
      }
    })
  }, []);

  const scrollToSettings = (id) => {
    setActiveSettingsSection(id);
    const container = settingsPagesRef.current;
    const el = document.getElementById(id);
    if (el && container) {
      container.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
    }
  };


  const [showGithubDialog, setShowGithubDialog] = useState(false)
  const [showGithubPAT, setShowGithubPAT] = useState(false)
  const githubPATInputRef = useRef(null)

  const [githubPAT, setGithubPAT] = useState('')
  const [gists, setGists] = useState([])
  const [gistsLoading, setGistsLoading] = useState(false)
  const [gistsError, setGistsError] = useState(null)

  const [aiFeatures, setAiFeatures] = useState(true)
  const [compactButtons, setCompactButtons] = useState(false)
  const [compactTabs, setCompactTabs] = useState(false)
  const [contextualExecution, setContextualExecution] = useState(false)
  const [defaultTabContent, setDefaultTabContent] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}');
      return s.defaultTabContent !== undefined ? s.defaultTabContent : "print('Synapse winning!')";
    } catch { return "print('Synapse winning!')"; }
  });
  const [defaultTabContentSaved, setDefaultTabContentSaved] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}');
      return s.defaultTabContent !== undefined ? s.defaultTabContent : "print('Synapse winning!')";
    } catch { return "print('Synapse winning!')"; }
  });
  const [displayInfoArea, setDisplayInfoArea] = useState(true)
  const [actionBarPos, setActionBarPos] = useState(1) 

  const [editorStyle, setEditorStyle] = useState(0) 

  const [editorScrollSpeed, setEditorScrollSpeed] = useState(300)
  const [fontSize, setFontSize] = useState(19)
  const [formatOnSave, setFormatOnSave] = useState(false)
  const [hideSidebar, setHideSidebar] = useState(false)
  const [languageServerOpen, setLanguageServerOpen] = useState(false)
  const [languageServer, setLanguageServer] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}');
      return s.languageServer || 'synapse';
    } catch { return 'synapse'; }
  });
  const [ligatures, setLigatures] = useState(false)
  const [luaLSP, setLuaLSP] = useState(true)
  const [maxTokensPerLine, setMaxTokensPerLine] = useState(10000)
  const [minimap, setMinimap] = useState(1) 

  const [unsavedWarningTab, setUnsavedWarningTab] = useState(null) 

  const [showUnsavedWarnings, setShowUnsavedWarnings] = useState(false)
  const [smoothCursor, setSmoothCursor] = useState(true)
  const [smoothMovement, setSmoothMovement] = useState(true)
  const [stickyScroll, setStickyScroll] = useState(false)
  const [tabLength, setTabLength] = useState(4)
  const [wordWrap, setWordWrap] = useState(false)

  
  const [instAutoScrollConsole, setInstAutoScrollConsole] = useState(false)
  const [instEnableViewports, setInstEnableViewports] = useState(false)
  const [instExplorerShowClassNames, setInstExplorerShowClassNames] = useState(false)
  const [instExplorerShowNilInstances, setInstExplorerShowNilInstances] = useState(false)
  const [instHideFromOBS, setInstHideFromOBS] = useState(false)
  const [instInstanceExplorer, setInstInstanceExplorer] = useState(false)
  const [instNotifyDangerousScript, setInstNotifyDangerousScript] = useState(false)
  const [instNotifyScriptError, setInstNotifyScriptError] = useState(false)
  const [instOpenDecompiledExternal, setInstOpenDecompiledExternal] = useState(false)
  const [instOutputConsole, setInstOutputConsole] = useState(false)
  const [instScriptEditor, setInstScriptEditor] = useState(false)
  const [instScriptsWindow, setInstScriptsWindow] = useState(false)

  
  const [instMiscAntiAFK, setInstMiscAntiAFK] = useState(false)
  const [instMiscEnableAutoExecute, setInstMiscEnableAutoExecute] = useState(false)
  
  useEffect(() => { instMiscEnableAutoExecuteRef.current = instMiscEnableAutoExecute; }, [instMiscEnableAutoExecute])

  
  const [instFpsCap, setInstFpsCap] = useState(60)
  const [instFpsEnabled, setInstFpsEnabled] = useState(false)
  const [instFpsLegacyAltEnter, setInstFpsLegacyAltEnter] = useState(false)
  const [instFpsNoCap, setInstFpsNoCap] = useState(false)
  const [instFpsVSync, setInstFpsVSync] = useState(false)

  const [instOffWindowUI, setInstOffWindowUI] = useState(false)
  const [instOnlySynapseErrors, setInstOnlySynapseErrors] = useState(false)
  const [instBatchDecompilerUseCache, setInstBatchDecompilerUseCache] = useState(false)
  const [instBatchDecompilerAutoCache, setInstBatchDecompilerAutoCache] = useState(false)
  const [showImGuiPanel, setShowImGuiPanel] = useState(false)
  const msConnectedRef = useRef(false)

  useEffect(() => {
    if (!msConnected) return
    const lua = `
warn("[SynapseUI] A")
warn("[SynapseUI] B")
warn("[SynapseUI] C")
warn("[SynapseUI] RW=" .. tostring(rawget(getgenv(), "RenderWindow")))
warn("[SynapseUI] syn=" .. tostring(rawget(getgenv(), "syn")))
warn("[SynapseUI] Z")
`
    window.electron?.msExecute?.(lua)
  }, [msConnected])

  useEffect(() => {
    if (!msConnected) return

    const script = `
${loaderScript}
if getgenv().SynapseUILoader then
    getgenv().SynapseUILoader({
        instMiscAntiAFK = ${instMiscAntiAFK ? "true" : "false"}
    })
end`
    window.electron?.msExecute?.(script)
  }, [instMiscAntiAFK, msConnected])

  useEffect(() => {
    if (!msConnected) return

    const script = `
${loaderScript}
if getgenv().SynapseUILoader then
    getgenv().SynapseUILoader({
        instFpsEnabled = ${instFpsEnabled ? "true" : "false"},
        instFpsNoCap = ${instFpsNoCap ? "true" : "false"},
        instFpsCap = ${instFpsCap},
        instFpsVSync = ${instFpsVSync ? "true" : "false"},
        instFpsLegacyAltEnter = ${instFpsLegacyAltEnter ? "true" : "false"}
    })
end`
    window.electron?.msExecute?.(script)
  }, [instFpsEnabled, instFpsCap, instFpsNoCap, instFpsVSync, instFpsLegacyAltEnter, msConnected])

  const [logLSPErrors, setLogLSPErrors] = useState(false)
  const [maxLogCount, setMaxLogCount] = useState(720)
  const [preserveLogs, setPreserveLogs] = useState(false)
  const [showConsoleAtLaunch, setShowConsoleAtLaunch] = useState(false)

  const [tabIcons, setTabIcons] = useState({}) 

  const [alwaysOnTop, setAlwaysOnTop] = useState(false)
  const [classicLayout, setClassicLayout] = useState(false)
  const [dealignNavbar, setDealignNavbar] = useState(false)
  const [forgetOnDisconnect, setForgetOnDisconnect] = useState(false)

  const formatOnSaveRef = useRef(false) 

  const tabsRef = useRef([])
  const nextTabIdRef = useRef((() => {
    try {
      const saved = localStorage.getItem('synapse_tabs');
      const t = saved ? JSON.parse(saved) : null;
      if (t && t.length) return Math.max(...t.map(x => x.id)) + 1;
    } catch {}
    return 2;
  })())

  const forgetOnDisconnectRef = useRef(false) 

  const contextualExecutionRef = useRef(false) 

  const [interfaceScale, setInterfaceScale] = useState(100)
  const [logToFile, setLogToFile] = useState(false)
  const [navbarStyle, setNavbarStyle] = useState(0) 

  const [silentLaunch, setSilentLaunch] = useState(false)
  const [transparentWindow, setTransparentWindow] = useState(false)
  const [useTrayIcon, setUseTrayIcon] = useState(true)

  const [showRenameTab, setShowRenameTab] = useState(false)
  const [renameTabId, setRenameTabId] = useState(null)
  const [renameInitialValue, setRenameInitialValue] = useState('')
  const renameInputRef = useRef(null)
  const [pinnedTabs, setPinnedTabs] = useState(new Set())
  const [autoExecuteTabs, setAutoExecuteTabs] = useState(new Set())

  const BookmarksSidebarModule = () => (
  <div className="module w-full overflow-x-hidden">
    {bookmarksOpen && (
      bookmarks.length === 0 ? (
        <div className="px-2 py-1 text-xs opacity-40 italic">
          No bookmarks yet. Open a <code>synx:</code>
        </div>
      ) : (
        bookmarks.map((bm, i) => (
          <div
            key={i}
            className="node-caption group flex items-center py-0.5 pl-1 opacity-70 hover:opacity-100 cursor-pointer"
            title={bm.uri}
            onClick={() => {

              fetch(bm.uri)
                .then(r => r.text())
                .then(content => {
                  const newId = nextTabIdRef.current++
                  setTabs(prev => [...prev, { id: newId, title: bm.name, content }])
                  setActiveTab(newId)
                })
                .catch(() => {

                  const newId = nextTabIdRef.current++
                  setTabs(prev => [...prev, { id: newId, title: bm.name, content: `-- ${bm.uri}` }])
                  setActiveTab(newId)
                })
            }}
          >
            <iconify-icon
              icon="fluent:bookmark-20-filled"
              className="flex items-center justify-center w-4 min-w-[1rem]"
              style={{ color: 'rgb(250, 204, 21)' }}
            ></iconify-icon>
            <div className="ml-2 overflow-ellipsis whitespace-nowrap text-xs flex-1">{bm.name}</div>
            <div
              className="mr-1 opacity-0 group-hover:opacity-50 hover:!opacity-100 active:opacity-50 cursor-pointer"
              onClick={e => {
                e.stopPropagation()
                setBookmarks(prev => prev.filter((_, idx) => idx !== i))
              }}
            >
              <iconify-icon icon="fluent:dismiss-16-filled" className="flex items-center justify-center text-xs"></iconify-icon>
            </div>
          </div>
        ))
      )
    )}
  </div>
  )

  const PendingBookmarkDialog = () => pendingBookmark && (
  <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
    <div
      className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border"
      style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}
    >
      <div className="flex grow gap-4 p-4">
        <iconify-icon
          icon="fluent:bookmark-add-20-filled"
          className="flex items-center justify-center translate-y-1 text-2xl"
          style={{ color: 'white' }}
        ></iconify-icon>
        <div className="flex h-full flex-col gap-2">
          <div className="caption align-top text-xl font-bold">{t("ui-add-bookmark", "Add bookmark?")}</div>
          <div className="text-sm">
            <span className="opacity-60">hollywood wants to add a bookmark:</span>
            <div className="mt-1 font-semibold">{pendingBookmark.name}</div>
            <div
              className="mt-0.5 text-xs opacity-50 overflow-hidden overflow-ellipsis whitespace-nowrap max-w-xs"
              title={pendingBookmark.uri}
            >
              {pendingBookmark.uri}
            </div>
          </div>
        </div>
      </div>
      <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
        <div className="ml-auto flex gap-2">
          <button
            className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
            onClick={() => {
              setBookmarks(prev => {

                if (prev.some(b => b.uri === pendingBookmark.uri)) return prev
                return [...prev, pendingBookmark]
              })
              setPendingBookmark(null)

              setActivePage('editor')
            }}
          >
            Add bookmark
          </button>
          <button
            className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
            onClick={() => setPendingBookmark(null)}
          >
            {t("dialog-cancel", "Cancel")}
          </button>
        </div>
      </div>
    </div>
  </div>
  )

   const [experimentalSettings, setExperimentalSettings] = useState(true)
  const [enableSounds, setEnableSounds] = useState(false)
  const enableSoundsRef = useRef(false)
  useEffect(() => { enableSoundsRef.current = enableSounds }, [enableSounds])

  useEffect(() => {
    if (!enableSounds || !experimentalSettings) return;

    let lastPlayed = 0;
    const throttledPlay = (type) => {
      const now = Date.now();
      if (now - lastPlayed < 30) return;
      lastPlayed = now;
      UISoundEngine.play(type);
    };

    const handleGlobalClick = (e) => {
      const target = e.target.closest('button, .hw-button, .hw-checkbox, .opt-btn, .action-button');
      if (!target) return;
      if (target.classList.contains('hw-checkbox')) {
        throttledPlay(target.classList.contains('on') ? 'toggle-off' : 'toggle');
      } else if (target.classList.contains('opt-btn')) {
        throttledPlay('toggle');
      } else {
        throttledPlay('click');
      }
    };

    const notifContainer = document.getElementById('canvas-notifications');
    const notifObserver = notifContainer ? new MutationObserver((mutations) => {
      for (const mut of mutations) {
        if (mut.addedNodes.length > 0) { UISoundEngine.play('notification'); break; }
      }
    }) : null;
    notifObserver?.observe(notifContainer, { childList: true });

    document.addEventListener('mousedown', handleGlobalClick);
    return () => {
      document.removeEventListener('mousedown', handleGlobalClick);
      notifObserver?.disconnect();
    };
  }, [enableSounds, experimentalSettings]);

  const [enableNewConnections, setEnableNewConnections] = useState(true)
  const [debugMode, setDebugMode] = useState(true)
  const defaultUiStrings = { 'lang.home': 'Home', 'lang.instances': 'Instances', 'lang.save': t("button-save-file", "Save") };
  const [uiStringInputs, setUiStringInputs] = useState({})
  const [activeDebugTab, setActiveDebugTab] = useState('injector')
  const [debugFlags, setDebugFlags] = useState({ enableRemoteInterface: true, enablePackaging: true, developerPreview: true, enableThirdPartyPowertools: true, enableExperimentalPlatforms: true, enableExperimentalHtmlInstances: true, enableExperimentalReconciliation: true, enableNewConsoleProtocol: true, enableEditorDocking: true, enablePagedDocumentation: true, enableNewEditor: true })

  const debugPagesRef = useRef(null);

  const debugScrollRafRef = useRef(null)
  const handleDebugScroll = useCallback(() => {
    if (debugScrollRafRef.current) return
    debugScrollRafRef.current = requestAnimationFrame(() => {
      debugScrollRafRef.current = null
      if (!debugPagesRef.current) return
      const scrollPos = debugPagesRef.current.scrollTop + 100
      const sections = ['debug-injector', 'debug-instances', 'debug-themes', 'debug-lang', 'debug-flags']
      for (const section of sections) {
        const el = document.getElementById(section)
        if (el && el.offsetTop <= scrollPos && (el.offsetTop + el.offsetHeight) > scrollPos) {
          setActiveDebugTab(section.replace('debug-', ''))
          break
        }
      }
    })
  }, []);

  const scrollToDebug = (id) => {
    setActiveDebugTab(id.replace('debug-', ''));
    const container = debugPagesRef.current;
    const el = document.getElementById(id);
    if (el && container) {
      container.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
    }
  };

  const [uiOverrides, setUiOverrides] = useState({ execute: t("button-execute", "Execute"), clear: t("button-clear", "Clear"), open: t("button-open-file", "Open"), save: t("button-save-file", "Save") })

  
  const themeMap = useMemo(() => {
    const themes = getAvailableThemes()
    const map = {}
    themes.forEach(themeId => { map[themeIdToDisplayName(themeId)] = themeId })
    return map
  }, [])
  const availableThemeNames = useMemo(() => Object.keys(themeMap).sort(), [themeMap])

  const [customThemes, setCustomThemes] = useState([])
  useEffect(() => {
    const load = () => {
      const fn = window.electron?.listCustomThemes
      if (fn) fn().then(list => setCustomThemes(list || [])).catch(() => {})
    }
    load()
  }, [])

  function rgbToHex(rgb) {
    if (!rgb || rgb === 'transparent') return null
    const m = rgb.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
    if (!m) return null
    return '#' + [m[1], m[2], m[3]].map(x => parseInt(x).toString(16).padStart(2, '0')).join('')
  }

  function readClass(cls) {
    const el = document.createElement('div')
    el.className = cls
    el.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
    document.body.appendChild(el)
    const s = getComputedStyle(el)
    const result = { bg: s.backgroundColor, color: s.color }
    document.body.removeChild(el)
    return result
  }

  function isColorDark(hex) {
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return (r * 299 + g * 587 + b * 114) / 1000 < 128
  }

  const msDetachingRef = useRef(false) 

  useEffect(() => {
    const timer = setTimeout(() => setGatewayVisible(false), 1800)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current)
      scanIntervalRef.current = null
    }

    if (!injectionEnabled || msConnected) return

    if (!msAttachingRef.current) msAttach()

    scanIntervalRef.current = setInterval(() => {
      if (!msAttachingRef.current) msAttach()
    }, 3000)

    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current)
        scanIntervalRef.current = null
      }
    }
  }, [injectionEnabled, msConnected])

  useEffect(() => {
    const offDisconnect = window.electron?.onMsDisconnected?.(() => {
      setMsConnected(false)
      setMsPid(null)
      msAttachingRef.current = false

      if (forgetOnDisconnectRef.current) {
        setTabs(prev => prev.map(t => ({ ...t, attachedInstance: null })))
      }

      if (!msDetachingRef.current) {
        const id = addTask('Disconnected from Roblox')
        setTimeout(() => updateTask(id, 'Disconnected from Roblox', 'error'), 0)
        if (enableSoundsRef.current) UISoundEngine.play('connection-off')
      }

      msDetachingRef.current = false
    })

    const offTask = window.electron?.onTask?.((data) => {
      if (data.type === 'add') addTask(data.label)
      if (data.type === 'update') updateTask(data.id, data.label, data.status)
    })

    return () => {
      offDisconnect?.()
      offTask?.()
    }
  }, [])
    useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}')
      if (s.compactButtons       !== undefined) setCompactButtons(s.compactButtons)
      if (s.compactTabs          !== undefined) setCompactTabs(s.compactTabs)
      if (s.contextualExecution  !== undefined) setContextualExecution(s.contextualExecution)
      if (s.fontSize             !== undefined) setFontSize(s.fontSize)
      if (s.ligatures            !== undefined) setLigatures(s.ligatures)
      if (s.minimap              !== undefined) setMinimap(s.minimap)
      if (s.smoothCursor         !== undefined) setSmoothCursor(s.smoothCursor)
      if (s.smoothMovement       !== undefined) setSmoothMovement(s.smoothMovement)
      if (s.stickyScroll         !== undefined) setStickyScroll(s.stickyScroll)
      if (s.tabLength            !== undefined) setTabLength(s.tabLength)
      if (s.wordWrap             !== undefined) setWordWrap(s.wordWrap)

      if (s.instAutoScrollConsole !== undefined) setInstAutoScrollConsole(s.instAutoScrollConsole)
      if (s.instEnableViewports !== undefined) setInstEnableViewports(s.instEnableViewports)
      if (s.instExplorerShowClassNames !== undefined) setInstExplorerShowClassNames(s.instExplorerShowClassNames)
      if (s.instExplorerShowNilInstances !== undefined) setInstExplorerShowNilInstances(s.instExplorerShowNilInstances)
      if (s.instHideFromOBS !== undefined) setInstHideFromOBS(s.instHideFromOBS)
      if (s.instInstanceExplorer !== undefined) setInstInstanceExplorer(s.instInstanceExplorer)
      if (s.instNotifyDangerousScript !== undefined) setInstNotifyDangerousScript(s.instNotifyDangerousScript)
      if (s.instNotifyScriptError !== undefined) setInstNotifyScriptError(s.instNotifyScriptError)
      if (s.instOpenDecompiledExternal !== undefined) setInstOpenDecompiledExternal(s.instOpenDecompiledExternal)
      if (s.instOutputConsole !== undefined) setInstOutputConsole(s.instOutputConsole)
      if (s.instScriptEditor !== undefined) setInstScriptEditor(s.instScriptEditor)
      if (s.instScriptsWindow !== undefined) setInstScriptsWindow(s.instScriptsWindow)

      if (s.instMiscAntiAFK !== undefined) setInstMiscAntiAFK(s.instMiscAntiAFK)
      if (s.instMiscEnableAutoExecute !== undefined) setInstMiscEnableAutoExecute(s.instMiscEnableAutoExecute)

      if (s.instFpsCap !== undefined) setInstFpsCap(s.instFpsCap)
      if (s.instFpsEnabled !== undefined) setInstFpsEnabled(s.instFpsEnabled)
      if (s.instFpsLegacyAltEnter !== undefined) setInstFpsLegacyAltEnter(s.instFpsLegacyAltEnter)
      if (s.instFpsNoCap !== undefined) setInstFpsNoCap(s.instFpsNoCap)
      if (s.instFpsVSync !== undefined) setInstFpsVSync(s.instFpsVSync)

      if (s.formatOnSave         !== undefined) setFormatOnSave(s.formatOnSave)
      if (s.luaLSP               !== undefined) setLuaLSP(s.luaLSP)
      if (s.maxTokensPerLine     !== undefined) setMaxTokensPerLine(s.maxTokensPerLine)
      if (s.logLSPErrors         !== undefined) setLogLSPErrors(s.logLSPErrors)
      if (s.maxLogCount          !== undefined) setMaxLogCount(s.maxLogCount)
      if (s.preserveLogs         !== undefined) setPreserveLogs(s.preserveLogs)
      if (s.showConsoleAtLaunch  !== undefined) { setShowConsoleAtLaunch(s.showConsoleAtLaunch); if (s.showConsoleAtLaunch) window.electron?.openConsole?.() }
      if (s.alwaysOnTop          !== undefined) setAlwaysOnTop(s.alwaysOnTop)
      if (s.classicLayout        !== undefined) setClassicLayout(s.classicLayout)
      if (s.dealignNavbar        !== undefined) setDealignNavbar(s.dealignNavbar)
      if (s.forgetOnDisconnect   !== undefined) setForgetOnDisconnect(s.forgetOnDisconnect)
      if (s.interfaceScale       !== undefined) setInterfaceScale(s.interfaceScale)
      if (s.logToFile            !== undefined) setLogToFile(s.logToFile)
      if (s.silentLaunch         !== undefined) setSilentLaunch(s.silentLaunch)
      if (s.transparentWindow    !== undefined) setTransparentWindow(s.transparentWindow)
      if (s.useTrayIcon          !== undefined) setUseTrayIcon(s.useTrayIcon)
      if (s.navbarStyle          !== undefined) setNavbarStyle(s.navbarStyle)
      if (s.sidebarPos           !== undefined) setSidebarPos(s.sidebarPos)
      if (s.actionBarPos         !== undefined) setActionBarPos(s.actionBarPos)
      if (s.editorStyle          !== undefined) setEditorStyle(s.editorStyle)
      if (s.displayInfoArea      !== undefined) setDisplayInfoArea(s.displayInfoArea)
      if (s.hideSidebar          !== undefined) setHideSidebar(s.hideSidebar)
      if (s.languageServer       !== undefined) setLanguageServer(s.languageServer)
      if (s.defaultTabContent    !== undefined) { setDefaultTabContent(s.defaultTabContent); setDefaultTabContentSaved(s.defaultTabContent) }
      if (s.editorScrollSpeed    !== undefined) setEditorScrollSpeed(s.editorScrollSpeed)
      if (s.aiFeatures           !== undefined) setAiFeatures(s.aiFeatures)
      if (s.showUnsavedWarnings  !== undefined) setShowUnsavedWarnings(s.showUnsavedWarnings)
      if (s.experimentalSettings !== undefined) setExperimentalSettings(s.experimentalSettings)
        if (s.enableSounds !== undefined) setEnableSounds(s.enableSounds)
        if (s.dataModelSync !== undefined) setDataModelSync(s.dataModelSync)
        if (s.enableNewConnections !== undefined) setEnableNewConnections(s.enableNewConnections)
        if (s.debugMode !== undefined) setDebugMode(true)
        if (s.uiOverrides !== undefined) { setUiOverrides(prev => ({...prev, ...s.uiOverrides})) }
      if (s.directories          !== undefined) setDirectories(s.directories)
    } catch {}
  }, []) 

  const saveSettingsTimerRef = useRef(null)
  useEffect(() => {
    if (!isMounted.current) return
    if (saveSettingsTimerRef.current) clearTimeout(saveSettingsTimerRef.current)
    saveSettingsTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem('synapse_settings', JSON.stringify({
          compactButtons, compactTabs, contextualExecution,
          fontSize, ligatures, minimap, smoothCursor, smoothMovement,
          stickyScroll, tabLength, wordWrap, formatOnSave,
          instAutoScrollConsole, instEnableViewports, instExplorerShowClassNames, instExplorerShowNilInstances,
          instHideFromOBS, instInstanceExplorer, instNotifyDangerousScript, instNotifyScriptError,
          instOpenDecompiledExternal, instOutputConsole, instScriptEditor, instScriptsWindow,
          instMiscAntiAFK, instMiscEnableAutoExecute,
          instFpsCap, instFpsEnabled, instFpsLegacyAltEnter, instFpsNoCap, instFpsVSync,
          luaLSP, maxTokensPerLine, logLSPErrors, maxLogCount, preserveLogs,
          showConsoleAtLaunch, alwaysOnTop, classicLayout, dealignNavbar,
          forgetOnDisconnect, interfaceScale,
          logToFile, silentLaunch, transparentWindow, useTrayIcon,
          navbarStyle, sidebarPos, actionBarPos, editorStyle,
          displayInfoArea, hideSidebar, defaultTabContent: defaultTabContentSaved, languageServer,
          editorScrollSpeed, aiFeatures, showUnsavedWarnings, experimentalSettings, enableSounds,
          directories, selectedTheme, dataModelSync, enableNewConnections, debugMode, uiOverrides,
        }))
      } catch {}
    }, 400)
  }, [
    compactButtons, compactTabs, contextualExecution,
    fontSize, ligatures, minimap, smoothCursor, smoothMovement,
    stickyScroll, tabLength, wordWrap, formatOnSave,
    instAutoScrollConsole, instEnableViewports, instExplorerShowClassNames, instExplorerShowNilInstances,
    instHideFromOBS, instInstanceExplorer, instNotifyDangerousScript, instNotifyScriptError,
    instOpenDecompiledExternal, instOutputConsole, instScriptEditor, instScriptsWindow,
    instMiscAntiAFK, instMiscEnableAutoExecute,
    instFpsCap, instFpsEnabled, instFpsLegacyAltEnter, instFpsNoCap, instFpsVSync,
    luaLSP, maxTokensPerLine, logLSPErrors, maxLogCount, preserveLogs,
    showConsoleAtLaunch, alwaysOnTop, classicLayout, dealignNavbar,
    forgetOnDisconnect, interfaceScale,
    logToFile, silentLaunch, transparentWindow, useTrayIcon,
    navbarStyle, sidebarPos, actionBarPos, editorStyle,
    displayInfoArea, hideSidebar, defaultTabContentSaved, languageServer,
    editorScrollSpeed, aiFeatures, showUnsavedWarnings, experimentalSettings, enableSounds,
    directories, selectedTheme, dataModelSync, enableNewConnections, debugMode, uiOverrides,
  ])

  useEffect(() => { isMounted.current = true }, [])

  useEffect(() => {
    activeTabRef.current = activeTab
    formatOnSaveRef.current = formatOnSave
    tabsRef.current = tabs
    forgetOnDisconnectRef.current = forgetOnDisconnect
    contextualExecutionRef.current = contextualExecution
    interfaceScaleRef.current = interfaceScale
  }, [activeTab, formatOnSave, tabs, forgetOnDisconnect, contextualExecution, interfaceScale])
  useEffect(() => { msConnectedRef.current = msConnected }, [msConnected])
  useEffect(() => { window.electron?.setAlwaysOnTop(alwaysOnTop) }, [alwaysOnTop])
  useEffect(() => { window.electron?.setTransparent(transparentWindow) }, [transparentWindow])
  useEffect(() => { window.electron?.setTray(useTrayIcon) }, [useTrayIcon])
  useEffect(() => { window.electron?.setSilentLaunch(silentLaunch) }, [silentLaunch])
  useEffect(() => { window.electron?.toggleLogToFile(logToFile) }, [logToFile])

  useEffect(() => {
    const saved = localStorage.getItem('githubPAT')
      if (saved) {
        setGithubPAT(saved)
        fetchGists(saved)
         }
    }, [])

  useEffect(() => {
    window.__synapseShowAiError = () => setShowAiError(true)
    return () => { delete window.__synapseShowAiError }
  }, [])

  useEffect(() => {
    const currentTab = tabs.find(t => t.id === activeTab)

    window.electron?.setActivity(
      currentTab?.title || 'Untitled tab'
    )
  }, [activeTab, tabs])

  useEffect(() => {
    initLSP()
  }, [])

  useEffect(() => {
    const offDeepLink = window.electron?.onDeepLink?.((data) => {
      setPendingBookmark(data)
    })
    // Consume any deeplink that arrived before the renderer was ready (e.g. cold launch)
    window.electron?.consumePendingDeepLink?.().then(link => {
      if (!link) return
      try {
        const withoutScheme = link.replace(/^synx:\/\//, '')
        const slashIdx = withoutScheme.indexOf('/')
        const payload = slashIdx === -1 ? '' : withoutScheme.slice(slashIdx + 1)
        const data = JSON.parse(decodeURIComponent(escape(atob(payload))))
        setPendingBookmark(data)
      } catch {}
    }).catch(() => {})
    return () => offDeepLink?.()
  }, [])


  useEffect(() => {
    document.body.style.zoom = `${interfaceScale}%`
  }, [interfaceScale])

  useEffect(() => {
    if (!logLSPErrors) return
    let d = null
    loader.init().then(monaco => {
      d = monaco.editor.onDidChangeMarkers(([uri]) => {
        const markers = monaco.editor.getModelMarkers({ resource: uri })
        markers.forEach(m => {
          window.electron?.consolePrint?.(`[LSP ${m.severity === 8 ? 'Error' : 'Warning'}] ${uri.path}:${m.startLineNumber} - ${m.message}`)
        })
      })
    })
    return () => { if (d) d.dispose() }
  }, [logLSPErrors])

  useEffect(() => {
    const handler = (e) => {
if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault()
        setHideSidebar(v => !v)
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'O') {
        e.preventDefault()
        const editor = editorsRef.current[activeTabRef.current]
        if (editor) editor.getAction('editor.action.gotoSymbol')?.run()
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'R') {
        e.preventDefault()
        const editor = editorsRef.current[activeTabRef.current]
        if (editor) editor.getAction('editor.action.startFindReplaceAction')?.run()
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        const tabId = activeTabRef.current
        const tab = tabsRef.current.find(t => t.id === tabId)
        if (!tab) return
        
        const editor = editorsRef.current[tabId]
        if (formatOnSaveRef.current && editor) {
          editor.getAction('editor.action.formatDocument')?.run()
        }
        
        if (tab.filePath) {
          const content = modelsRef.current[tabId]?.getValue() ?? ''
          window.electron?.saveFile?.(tab.filePath, content)
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const reloadPlugins = () => {
    if (!enablePlugins) return
    const fn = window.electron?.listPlugins
    if (fn) fn().then(list => setPlugins(list || [])).catch(() => setPlugins([]))
  }

  useEffect(() => {
    localStorage.setItem('enablePlugins', JSON.stringify(enablePlugins))
    if (!enablePlugins) { setPlugins([]); return }
    reloadPlugins()
  }, [enablePlugins])

  useEffect(() => {
    localStorage.setItem('pluginEnabled', JSON.stringify(pluginEnabled))
  }, [pluginEnabled])

  useEffect(() => {
    localStorage.setItem('pluginOptions', JSON.stringify(pluginOptions))
  }, [pluginOptions])

  useEffect(() => {
    const unsubUpdate = window.electron?.onEditorUpdated?.((data) => {
      const model = modelsRef.current[data.tabId]
      if (model && !model.isDisposed() && model.getValue() !== data.content) {
        model.setValue(data.content)
      }
    })
    const unsubExec = window.electron?.onEditorExecuteTab?.((data) => {
      executeTab(data.tabId)
    })
    return () => {
      if (unsubUpdate) unsubUpdate()
      if (unsubExec) unsubExec()
    }
  }, [])

  useEffect(() => {
    let css = ''
    if (enablePlugins) {
      plugins.forEach(plugin => {
        if (!pluginEnabled[plugin.id] || !plugin.options) return
        plugin.options.forEach(opt => {
          if (opt.type === 'boolean' && opt.css && pluginOptions[`${plugin.id}__${opt.id}`]) {
            css += opt.css + '\n'
          }
        })
      })
    }
    let el = document.getElementById('plugin-styles')
    if (!el) { el = document.createElement('style'); el.id = 'plugin-styles'; document.head.appendChild(el) }
    el.textContent = css
  }, [enablePlugins, plugins, pluginEnabled, pluginOptions])

  useEffect(() => {
    const applySelectedTheme = async () => {
      // Check if it's a custom theme first
      const custom = customThemes.find(t => t.name === selectedTheme || t.id === selectedTheme)
      if (custom) {
        const css = await window.electron?.loadCustomTheme?.(custom)
        if (css) {
          let el = document.getElementById('synapse-theme')
          if (!el) { el = document.createElement('style'); el.id = 'synapse-theme'; document.head.appendChild(el) }
          el.textContent = css
          window.electron?.notifyThemeChange?.(custom.id)
        }
        return
      }

      const themeId = themeMap[selectedTheme]
      if (!themeId) return

      await applyTheme(themeId)
      window.electron?.notifyThemeChange?.(themeId)

      const isHollywoodGlass = themeId === 'hollywood-glass'
      if (isHollywoodGlass && transparentWindow) {
        try {
          await window.electron?.invoke?.('liquidglass:enable')

        } catch (e) {
          console.warn('[Theme] Liquid glass enable failed:', e.message)
        }
      } else {
        try {
          await window.electron?.invoke?.('liquidglass:disable')

        } catch (e) {
          
        }
      }
      
      
      const settings = getThemeSettings(themeId)

      if (settings && settings.settingOverrides && Object.keys(settings.settingOverrides).length > 0) {

        setPendingThemeSettings(settings)
        setShowThemeOverride(true)
      }
      
      localStorage.setItem("selectedTheme", selectedTheme)
    }
    
    applySelectedTheme()
  }, [selectedTheme, transparentWindow, customThemes])



  
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent'
    document.body.style.backgroundColor = 'transparent'
    const root = document.getElementById('root')
    if (root) root.style.backgroundColor = 'transparent'

  }, [])

  useEffect(() => {
    const savedKey = localStorage.getItem('synapseai_key')
    setHasOpenAIKey(!!savedKey)
  }, [])

  useEffect(() => {
    loader.init().then(monaco => {
      if (!luaLSP) {
        monaco.editor.getEditors().forEach(e => e.updateOptions({
          quickSuggestions: false,
          suggestOnTriggerCharacters: false,
          parameterHints: { enabled: false },
        }))
      } else {
        monaco.editor.getEditors().forEach(e => e.updateOptions({
          quickSuggestions: true,
          suggestOnTriggerCharacters: true,
          parameterHints: { enabled: true },
        }))
      }
    })
  }, [luaLSP])

  const addTab = () => {
    const newId = nextTabIdRef.current++
    setTabs(prev => [...prev, { id: newId, title: 'Untitled tab', content: defaultTabContentSaved }])
    setActiveTab(newId)
  }

  const openFileInTab = async (path) => {
    try {
      const content = await window.electron.readFile(path);
      const name = path.split(/[\\/]/).pop();
      const newId = nextTabIdRef.current++;
      setTabs(prev => [...prev, { id: newId, title: name, content }]);
      setActiveTab(newId);
      setActivePage('editor');
    } catch (err) {

    }
  }

  const openFileInTabRef = useRef(null)
  openFileInTabRef.current = openFileInTab

  useEffect(() => {
    window.electron?.getOpenFilePath?.().then(path => {
      if (path) openFileInTabRef.current?.(path);
    });

    const offOpenFile = window.electron?.onOpenFile?.((path) => {
      if (path) openFileInTabRef.current?.(path);
    });

    return () => {
      if (offOpenFile) offOpenFile();
    }
  }, []);

  const closeTab = (id) => {
    if (tabsRef.current.length <= 1) return
    if (pinnedTabs.has(id)) return
    const model = modelsRef.current[id]
    const content = model && !model.isDisposed() ? model.getValue() : (tabsRef.current.find(t => t.id === id)?.content ?? '')
    const hasContent = content.trim().length > 0
    if (showUnsavedWarnings && hasContent) {
      setUnsavedWarningTab(id)
      return
    }
    forceCloseTab(id)
  }

  const forceCloseTab = (id) => {
    const remaining = tabsRef.current.filter(t => t.id !== id)
    setTabs(remaining)
    if (activeTabRef.current === id) setActiveTab(remaining[remaining.length - 1].id)
    setUnsavedWarningTab(null)
    setTimeout(() => {
      const model = modelsRef.current[id]
      if (model && !model.isDisposed()) model.dispose()
      delete modelsRef.current[id]
      delete editorsRef.current[id]
    }, 0)
  }

  const updateTabContent = (id, value) => {
    setTabs(prev => prev.map(t => t.id === id ? { ...t, content: value } : t))
  }

  const pageClass = (name) =>
    `t-0 l-0 absolute flex h-full w-full flex-col overflow-y-auto ${
      activePage === name 
        ? 'pointer-events-auto opacity-100' 
        : 'pointer-events-none opacity-0'
    }`;

  async function fetchGists(token) {
  setGistsLoading(true)
  setGistsError(null)
  try {
    const res = await fetch('https://api.github.com/gists', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    })
    if (!res.ok) {
      if (res.status === 401) throw new Error('Invalid token — please re-enter your PAT.')
      throw new Error(`GitHub error: ${res.status}`)
    }
    const data = await res.json()
    setGists(data)
  } catch (err) {
    setGistsError(err.message)
  } finally {
    setGistsLoading(false)
  }
  }

  function handleOpenAiError(status) {
    if (status === 401 || status === 402 || status === 429 || status === 'auth') {
      setShowAiError(true)
    }
  }

  async function openGistInTab(gist) {
    try {
      const res = await fetch(`https://api.github.com/gists/${gist.id}`, {
        headers: {
          Authorization: `Bearer ${githubPAT}`,
          Accept: 'application/vnd.github+json',
        },
      })
      const data = await res.json()
      const files = Object.values(data.files)
      const file = files.find(f => f.filename.endsWith('.lua')) || files[0]
      if (!file) return

      const content = file.content || ''
      const newId = nextTabIdRef.current++
      setTabs(prev => [...prev, { id: newId, title: file.filename, content }])
      setActiveTab(newId)
    } catch {
    }
  }

  const editorOptions = useMemo(() => ({
    fontSize, lineHeight: 26, letterSpacing: 0,
    fontFamily: '"SF Mono", Monaco, Menlo, Consolas, "Ubuntu Mono", "Liberation Mono", "DejaVu Sans Mono", "Courier New", monospace',
    fontWeight: 'normal',
    fontLigatures: ligatures,
    minimap: { enabled: minimap !== 0, side: minimap === 2 ? 'left' : 'right' },
    quickSuggestions: luaLSP,
    suggestOnTriggerCharacters: luaLSP,
    parameterHints: { enabled: luaLSP },
    scrollBeyondLastLine: false,
    smoothScrolling: smoothMovement,
    cursorSmoothCaretAnimation: smoothCursor ? 'on' : 'off',
    cursorStyle: 'line',
    lineNumbers: 'on',
    wordWrap: wordWrap ? 'on' : 'off',
    glyphMargin: true,
    mouseWheelScrollSensitivity: editorScrollSpeed / 100,
    tabSize: tabLength,
    stickyScroll: { enabled: stickyScroll },
    maxTokenizationLineLength: maxTokensPerLine,
    semanticHighlighting: { enabled: true },
  }), [fontSize, ligatures, minimap, luaLSP, smoothMovement, smoothCursor, wordWrap, editorScrollSpeed, tabLength, stickyScroll, maxTokensPerLine])

  return (
  <div className="flex flex-col w-full h-full overflow-hidden">
    	<div className="hw-titlebar flex items-center w-full h-8">
    	    <div id="titlebar-branding" className="flex h-2/3 pl-2">
    	        <div id="titlebar-logo" className="w-24 h-full bg-contain bg-no-repeat align-top"></div>
    	    </div>
    	    <div id="titlebar-middle-text" className="hidden mx-auto">hollywood v3.0</div>
    	    <div id="controls" className="flex ml-auto z-10">
    	        <div className="control p-2" id="ban_control_feedback"> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:emoji-16-filled" data-inline="false">
    	                <path fill="currentColor" d="M8 14A6 6 0 1 1 8 2a6 6 0 0 1 0 12M6.25 7.75a.75.75 0 1 0 0-1.5a.75.75 0 0 0 0 1.5m-.114 1.917a.5.5 0 1 0-.745.667A3.5 3.5 0 0 0 8 11.5a3.5 3.5 0 0 0 2.609-1.166a.5.5 0 1 0-.745-.667A2.5 2.5 0 0 1 8 10.5c-.74 0-1.405-.321-1.864-.833M9.75 7.75a.75.75 0 1 0 0-1.5a.75.75 0 0 0 0 1.5"></path>
    	            </svg> </div>
                {classicLayout && (
    	        <div className="control p-2" id="ban_control_hamburger" onClick={() => setShowHamburgerSidebar(true)}> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:list-16-regular" data-inline="false">
    	                <path fill="currentColor" d="M2 3.5a.5.5 0 0 1 .5-.5h8a.5.5 0 0 1 0 1h-8a.5.5 0 0 1-.5-.5m0 8a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1-.5-.5M2.5 7a.5.5 0 0 0 0 1h11a.5.5 0 0 0 0-1z"></path>
    	            </svg> </div>
                )}
    	        <div className="control p-2" id="ban_control_language" onClick={() => setShowLanguageSidebar(true)}> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:globe-16-regular" data-inline="false">
    	                <path fill="currentColor" d="M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 3c.374 0 .875.356 1.313 1.318q.141.313.26.682H6.427a6 6 0 0 1 .26-.682C7.125 3.356 7.627 3 8 3m-2.223.904q-.227.5-.393 1.096H4a5 5 0 0 1 2.038-1.6a6 6 0 0 0-.261.504M5.163 6A12 12 0 0 0 5 8c0 .699.057 1.373.163 2H3.416A5 5 0 0 1 3 8c0-.711.148-1.388.416-2zm.221 5q.166.596.393 1.096q.119.262.26.504A5 5 0 0 1 4 11zm1.043 0h3.146a6 6 0 0 1-.26.682C8.875 12.644 8.373 13 8 13c-.374 0-.875-.356-1.313-1.318a6 6 0 0 1-.26-.682m3.394-1H6.18A11 11 0 0 1 6 8c0-.714.064-1.39.179-2H9.82c.115.61.179 1.286.179 2s-.064 1.39-.179 2m.795 1H12a5 5 0 0 1-2.038 1.6q.143-.242.26-.504q.229-.5.394-1.096m1.968-1h-1.747A12 12 0 0 0 11 8c0-.699-.057-1.372-.163-2h1.747c.268.612.416 1.289.416 2s-.148 1.388-.416 2M9.962 3.4A5 5 0 0 1 12 5h-1.384a7.5 7.5 0 0 0-.393-1.096a6 6 0 0 0-.26-.504"></path>
    	            </svg> </div>
    	        <div className="control p-2" id="ban_control_minimize" aria-label="Minimize" onClick={() => window.electron?.minimize()}> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:subtract-16-regular" data-inline="false">
    	                <path fill="currentColor" d="M3 8a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8"></path>
    	            </svg> </div>
    	        <div className="control p-2" id="ban_control_maximize" aria-label="Maximize" onClick={() => window.electron?.maximize()}> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:maximize-16-regular" data-inline="false">
    	                <path fill="currentColor" d="M4.5 3A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 11.5 3zm0 1h7a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5"></path>
    	            </svg> </div>
    	        <div className="control p-2" id="ban_control_restore" style={{ display: 'none' }} aria-label="Restore"> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:full-screen-maximize-16-regular" data-inline="false">
    	                <path fill="currentColor" d="M3.75 3a.75.75 0 0 0-.75.75V5.5a.5.5 0 0 1-1 0V3.75C2 2.784 2.784 2 3.75 2H5.5a.5.5 0 0 1 0 1zM10 2.5a.5.5 0 0 1 .5-.5h1.75c.966 0 1.75.784 1.75 1.75V5.5a.5.5 0 0 1-1 0V3.75a.75.75 0 0 0-.75-.75H10.5a.5.5 0 0 1-.5-.5M2.5 10a.5.5 0 0 1 .5.5v1.75c0 .414.336.75.75.75H5.5a.5.5 0 0 1 0 1H3.75A1.75 1.75 0 0 1 2 12.25V10.5a.5.5 0 0 1 .5-.5m11 0a.5.5 0 0 1 .5.5v1.75A1.75 1.75 0 0 1 12.25 14H10.5a.5.5 0 0 1 0-1h1.75a.75.75 0 0 0 .75-.75V10.5a.5.5 0 0 1 .5-.5"></path>
    	            </svg> </div>
    	        <div className="control p-2" id="ban_control_close" aria-label={t("dialog-close", "Close")} onClick={() => window.electron?.close()}> <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:dismiss-16-regular" data-inline="false">
    	                <path fill="currentColor" d="m2.589 2.716l.057-.07a.5.5 0 0 1 .638-.057l.07.057L8 7.293l4.646-4.647a.5.5 0 0 1 .708.708L8.707 8l4.647 4.646a.5.5 0 0 1 .057.638l-.057.07a.5.5 0 0 1-.638.057l-.07-.057L8 8.707l-4.646 4.647a.5.5 0 0 1-.708-.708L7.293 8L2.646 3.354a.5.5 0 0 1-.057-.638l.057-.07z"></path>
    	            </svg> </div>
    	    </div>
    	</div>

    	<div id="application" className="flex flex-col max-w-full max-h-full w-full h-full select-none overflow-hidden">
    	    <div id="gateway-page" className="absolute top-0 left-0 z-50 flex h-full w-full items-center justify-center bg-cover bg-center" style={{ backgroundImage: `url(${loginBgNight})`, animation: gatewayVisible ? 'gateway-fade-in 600ms ease-out forwards' : 'gateway-fade-out 500ms ease-in forwards', pointerEvents: gatewayVisible ? 'auto' : 'none' }}>
    	        <div id="logo-container" className="flex w-1/4 flex-col items-center justify-center gap-4"> <img id="logo" src={logoWhite} className="w-2/3 drop-shadow-md" />
    	            <div id="extra" className="flex flex-col gap-2">
    	                <div id="" className="h-8 w-8"> <svg className="CircularProgressbar path" viewBox="0 0 100 100" data-test-id="CircularProgressbar">
    	                        <path className="CircularProgressbar-trail" d="
          M 50,50
          m 0,-44
          a 44,44 0 1 1 0,88
          a 44,44 0 1 1 0,-88
        " strokeWidth="12" fillOpacity="0" style={{ stroke: 'rgba(0, 0, 0, 0.5)', strokeLinecap: 'butt', strokeDasharray: '276.46px, 276.46px', strokeDashoffset: '0px' }}></path>
    	                        <path className="CircularProgressbar-path" d="
          M 50,50
          m 0,-44
          a 44,44 0 1 1 0,88
          a 44,44 0 1 1 0,-88
        " strokeWidth="12" fillOpacity="0" style={{ stroke: 'white', strokeLinecap: 'butt', transitionDuration: '0.1s', strokeDasharray: '276.46px, 276.46px', strokeDashoffset: '82.938px' }}></path>
    	                    </svg> </div>
    	                <div id="subtitle"></div>
    	            </div>
    	        </div>
    	    </div>
    	    <div id="canvas-progress" className="l-0 absolute top-0 z-50 flex h-full w-full opacity-100 pointer-events-none overflow-x-hidden">
    	        <div className="absolute flex h-full w-full select-none items-center justify-center text-white transition-colors pointer-events-none bg-transparent"></div>
    	        <div className="flex h-full w-full select-none items-end justify-end">
    	            <div
    	              className="hw-progress-view m-8 flex w-[24rem] flex-col rounded-md border transition-all"
    	              style={{ animation: tasks.length > 0 ? '100ms ease-out 0s 1 normal forwards running elem-blur-in' : '100ms ease-out 0s 1 normal forwards running elem-blur-out', opacity: tasks.length > 0 ? 1 : 0, pointerEvents: tasks.length > 0 ? 'auto' : 'none' }}
    	            >
    	                <div className="caption rounded-t-md border-b p-2 font-bold">{t("control-tasks", "Tasks")}</div>
    	                <div className="tasks flex grow flex-col divide-y rounded-b-md">
    	                  {tasks.map(task => (
    	                    <div key={task.id} className="flex items-center gap-3 px-3 py-2 text-sm">
    	                      {task.status === 'running' && (
    	                        <iconify-icon icon="svg-spinners:ring-resize" className="flex items-center justify-center flex-shrink-0 text-base" style={{color: 'var(--hw-accent, #a78bfa)'}}></iconify-icon>
    	                      )}
    	                      {task.status === 'done' && (
    	                        <iconify-icon icon="fluent:checkmark-circle-20-filled" className="flex items-center justify-center flex-shrink-0 text-base" style={{color: '#4ade80'}}></iconify-icon>
    	                      )}
    	                      {task.status === 'error' && (
    	                        <iconify-icon icon="fluent:dismiss-circle-20-filled" className="flex items-center justify-center flex-shrink-0 text-base" style={{color: '#f87171'}}></iconify-icon>
    	                      )}
    	                      <span className={task.status === 'error' ? 'text-red-400' : task.status === 'done' ? 'opacity-60' : ''}>{task.label}</span>
    	                    </div>
    	                  ))}
    	                </div>
    	            </div>
    	        </div>
    	    </div>
    	    <div id="canvas-dialog" className="l-0 absolute top-0 z-50 flex h-full w-full opacity-100 pointer-events-none overflow-x-hidden">

    	    </div>
    	    <div id="canvas-menus" className="l-0 absolute top-0 z-50 flex h-full w-full opacity-100 pointer-events-none overflow-x-hidden"></div>
    	    <div id="canvas-language" className={`l-0 absolute top-0 z-50 flex h-full w-full overflow-x-hidden ${showLanguageSidebar ? 'show pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`}>
    	        <div className="bar" style={{ paddingTop: '0.5em' }}> <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1  cursor-default undefined" style={{ marginLeft: '0.5em' }} onClick={() => setShowLanguageSidebar(false)}>{t("dialog-close", "Close")}</button>
    	            <div className="language" onClick={() => { setCurrentLanguage("english"); localStorage.setItem("synapse_language", "english"); setShowLanguageSidebar(false); }}>
    	                <div className="name">English</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇺🇸" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1fa-1f1f8.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("filipino"); localStorage.setItem("synapse_language", "filipino"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Filipino</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇵🇭" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f5-1f1ed.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("german"); localStorage.setItem("synapse_language", "german"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Deutsch</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇩🇪" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1e9-1f1ea.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("hungarian"); localStorage.setItem("synapse_language", "hungarian"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Magyar</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇭🇺" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1ed-1f1fa.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("indonesian"); localStorage.setItem("synapse_language", "indonesian"); setShowLanguageSidebar(false); }}>
    	                <div className="name">bahasa Indonesia</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇮🇩" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1ee-1f1e9.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("italian"); localStorage.setItem("synapse_language", "italian"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Italiano</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇮🇹" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1ee-1f1f9.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("korean"); localStorage.setItem("synapse_language", "korean"); setShowLanguageSidebar(false); }}>
    	                <div className="name">한국어</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇰🇷" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f0-1f1f7.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("polish"); localStorage.setItem("synapse_language", "polish"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Polski</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇵🇱" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f5-1f1f1.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("portuguese-brazil"); localStorage.setItem("synapse_language", "portuguese-brazil"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Português (Brasil)</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇧🇷" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1e7-1f1f7.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("romanian"); localStorage.setItem("synapse_language", "romanian"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Română</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇷🇴" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f7-1f1f4.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("slovak"); localStorage.setItem("synapse_language", "slovak"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Slovenčina</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇸🇰" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f8-1f1f0.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("spanish"); localStorage.setItem("synapse_language", "spanish"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Español</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇪🇸" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1ea-1f1f8.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("thai"); localStorage.setItem("synapse_language", "thai"); setShowLanguageSidebar(false); }}>
    	                <div className="name">ภาษาไทย</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇹🇭" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f9-1f1ed.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("turkish"); localStorage.setItem("synapse_language", "turkish"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Türkçe</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇹🇷" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1f9-1f1f7.png" /> </div>
    	            </div>
    	            <div className="language" onClick={() => { setCurrentLanguage("vietnamese"); localStorage.setItem("synapse_language", "vietnamese"); setShowLanguageSidebar(false); }}>
    	                <div className="name">Tiếng Việt</div>
    	                <div className="flag"> <img draggable="false" className="emoji" alt="🇻🇳" src="https://twemoji.maxcdn.com/v/14.0.2/72x72/1f1fb-1f1f3.png" /> </div>
    	            </div>
    	        </div>
    	    </div>
    	        <div id="canvas-hamburger" className={`l-0 absolute top-0 z-50 flex h-full w-full bg-black/40 overflow-x-hidden transition-opacity duration-300 ${showHamburgerSidebar ? 'show pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`} onClick={() => setShowHamburgerSidebar(false)}>
                <div className="bar shadow-2xl" style={{ 
                    width: '320px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    marginLeft: 'auto', 
                    paddingTop: '0.5em', 
                    borderLeft: 'none', 
                    backgroundColor: 'rgba(22, 22, 22, 0.5)', 
                    backdropFilter: 'blur(12px)', 
                    WebkitBackdropFilter: 'blur(12px)', 
                    transform: showHamburgerSidebar ? 'translateX(0)' : 'translateX(100%)', 
                    transition: 'transform 157ms ease-in-out' 
                }} onClick={(e) => e.stopPropagation()}>
                    <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '6px 40px', gap: '10px', color: activePage === 'editor' ? 'white' : 'gray' }} onClick={()=> {setActivePage('editor'); setShowHamburgerSidebar(false);}}>
                        <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:window-console-20-filled"></iconify-icon> </div>
                        <div className="name">{t("page-editor", "Editor")}</div>
                    </div>
                    <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '6px 40px', gap: '10px', color: activePage === 'settings' ? 'white' : 'gray' }} onClick={()=> {setActivePage('settings'); setShowHamburgerSidebar(false);}}>
                        <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:settings-20-filled"></iconify-icon> </div>
                        <div className="name">{t("page-settings", "Settings")}</div>
                    </div>
                    <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '6px 40px', gap: '10px', color: activePage === 'themes' ? 'white' : 'gray' }} onClick={()=> {setActivePage('themes'); setShowHamburgerSidebar(false);}}>
                        <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:paint-brush-20-filled"></iconify-icon> </div>
                        <div className="name">{t("page-themes", "Themes")}</div>
                    </div>
                    <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '6px 40px', gap: '10px', color: activePage === 'plugins' ? 'white' : 'gray' }} onClick={()=> {setActivePage('plugins'); setShowHamburgerSidebar(false);}}>
                        <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:puzzle-piece-20-filled"></iconify-icon> </div>
                        <div className="name">{t("page-plugins", "Plugins")}</div>
                    </div>
                    <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '6px 40px', gap: '10px', color: activePage === 'instances' ? 'white' : 'gray' }} onClick={()=> {setActivePage('instances'); setShowHamburgerSidebar(false);}}>
                        <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:app-generic-20-filled"></iconify-icon> </div>
                        <div className="name">{t("page-instances", "Instance Settings")}</div>
                    </div>
                    {debugMode && (
                        <div className="language" style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', padding: '4px 40px', gap: '10px', color: activePage === 'debug' ? 'white' : 'gray' }} onClick={()=> {setActivePage('debug'); setShowHamburgerSidebar(false);}}>
                            <div className="iconify text-lg" style={{ display: 'flex' }}> <iconify-icon icon="fluent:bug-20-filled"></iconify-icon> </div>
                            <div className="name">{t("page-debug", "Debug")}</div>
                        </div>
                    )}
                </div>
            </div>
            <div id="canvas-notifications" className="l-0 absolute top-0 z-50 flex h-full w-full opacity-100 pointer-events-none overflow-x-hidden"></div>
            <div className={`hw-navigationbar ${navbarStyle === 1 ? 'fixed' : 'absolute'} ${classicLayout ? 'hidden' : 'flex'} h-8 items-center bg-transparent transition-all
              ${navbarStyle === 0
                ? `left-0 right-0 top-0 mx-auto ${dealignNavbar ? 'justify-start pl-2' : 'justify-center'}`
                : `left-0 top-8 flex-col w-8 h-[calc(100%-2rem)] ${dealignNavbar ? 'justify-start pt-2' : 'justify-center'}`
              }`}>
    	        <div id="nav-themes" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors drop-shadow-md ${activePage==='themes' ? 'select' : '' }`} style={{order: 2}} onClick={()=> setActivePage('themes')}> <iconify-icon icon="fluent:paint-brush-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:paint-brush-20-filled" className="flex items-center justify-center undefined"></iconify-icon> {t("page-themes", "Themes")}
    	            </div>
    	        </div>
    	        <div id="nav-plugins" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors ${activePage==='plugins' ? 'select' : '' }`} style={{order: 3}} onClick={()=> setActivePage('plugins')}> <iconify-icon icon="fluent:puzzle-piece-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:puzzle-piece-20-filled" className="flex items-center justify-center undefined"></iconify-icon> {t("page-plugins", "Plugins")}
    	            </div>
    	        </div>
    	        <div id="nav-instances" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors ${activePage==='instances' ? 'select' : '' }`} style={{order: 4}} onClick={()=> setActivePage('instances')}> <iconify-icon icon="fluent:app-generic-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:app-generic-20-filled" className="flex items-center justify-center undefined"></iconify-icon> {t("page-instances", "Instance Settings")}
    	            </div>
    	        </div>
              {debugMode && (
    	        <div id="nav-debug" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors ${activePage==='debug' ? 'select' : '' }`} style={{order: 5}} onClick={()=> setActivePage('debug')}> <iconify-icon icon="fluent:bug-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:bug-20-filled" className="flex items-center justify-center undefined"></iconify-icon>{t("page-debug", "Debug")}</div>
    	        </div>
              )}
    	        <div id="nav-editor" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors ${activePage==='editor' ? 'select' : '' }`} style={{order: 0}} onClick={()=> setActivePage('editor')}> <iconify-icon icon="fluent:window-console-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:window-console-20-filled" className="flex items-center justify-center undefined"></iconify-icon>{t("page-editor", "Editor")}</div>
    	        </div>
    	        <div id="nav-settings" className={`entry group relative m-0.5 flex items-center justify-center rounded-md p-1 transition-colors ${activePage==='settings' ? 'select' : '' }`} style={{order: 1}} onClick={()=> setActivePage('settings')}> <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center text-base"></iconify-icon>
    	            <div className={`label absolute z-20 flex items-center gap-1 rounded-md p-1 pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-hover:delay-500 whitespace-nowrap ${navbarStyle === 1 ? 'left-full top-0 ml-1' : 'top-full left-0 mt-1'}`}>
    	                <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center undefined"></iconify-icon>{t("page-settings", "Settings")}</div>
    	        </div>
    	    </div>
    	    <div className="absolute left-0 top-0 z-50 flex h-full w-full overflow-x-hidden transition-colors duration-300 pointer-events-none bg-transparent"></div>
    	    <div className="relative h-full" style={{paddingLeft: navbarStyle === 1 ? '2rem' : '0', boxSizing: 'border-box', width: '100%'}}> {/* }/ Theme page */} <div className={pageClass('themes')}>
    	            <div className="hw-multimenu flex h-full max-h-full w-full overflow-hidden min-h-0">
    	                <div className="list z-10 flex flex-col border-r lg:w-1/5">
    	                    <div title={t("category-general", "General")} className="entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2
                  ">
    	                        <iconify-icon icon="heroicons:wrench-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                        <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("category-general", "General")}</div>
    	                    </div>
    	                </div>
    	                <div className="flex max-h-full grow flex-col">
    	                    <div className="pages flex grow flex-col overflow-y-auto">
    	                        <div id="0" className="page">
    	                            <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
    	                                <iconify-icon icon="heroicons:wrench-solid" className="flex items-center justify-center undefined"></iconify-icon> {t("category-general", "General")}
    	                            </div>
    	                            <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
    	                                <div className="text flex flex-col">
    	                                    <div className="caption text-xs lg:text-base">{t("theme-available-title", "Available themes")}</div>
    	                                    <div className="description text-xs opacity-50">{t("theme-available-title", "Available themes")}</div>
    	                                </div>
                                      <div className="ml-auto flex gap-1 lg:gap-4">
                                        <div id="theme-selector" className="hw-dropdown min-w-[12rem] relative flex flex-col">
                                          <div className="selector flex items-center rounded-md px-2 py-1 border cursor-pointer" onClick={() => setDropdownOpen(!dropdownOpen)}>
                                            <div className="dropdown-entry p-1">{selectedTheme}</div>
                                            <iconify-icon icon="heroicons:chevron-down" className="flex items-center justify-center ml-auto transition-transform" style={{ transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}></iconify-icon>
                                          </div>
                                          <div className={`list z-10 flex-col absolute top-[calc(100%_+_0.5rem)] max-h-[50vh] overflow-y-auto w-full rounded-md border ${dropdownOpen ? 'flex' : 'hidden'}`}>
                                            {availableThemeNames.map(theme => (
                                              <div
                                                key={theme}
                                                className={`opacity-70 active:opacity-50 hover:opacity-100 ${selectedTheme === theme ? 'highlight' : ''}`}
                                                onClick={() => {
                                                  setSelectedTheme(theme);
                                                  localStorage.setItem('selectedTheme', theme);
                                                  setDropdownOpen(false);
                                                }}
                                              >
                                                <div className="dropdown-entry p-1">{theme}</div>
                                              </div>
                                            ))}
                                            {customThemes.length > 0 && (
                                              <>
                                                <div className="dropdown-entry p-1 opacity-30 text-xs pointer-events-none select-none border-t mt-1 pt-1">Custom</div>
                                                {customThemes.map(t => (
                                                  <div
                                                    key={t.id}
                                                    className={`opacity-70 active:opacity-50 hover:opacity-100 ${selectedTheme === t.name ? 'highlight' : ''}`}
                                                    onClick={() => {
                                                      setSelectedTheme(t.name);
                                                      localStorage.setItem('selectedTheme', t.name);
                                                      setDropdownOpen(false);
                                                    }}
                                                  >
                                                    <div className="dropdown-entry p-1">{t.name}</div>
                                                  </div>
                                                ))}
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </div>
    	                            </div>
    	                            <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
    	                                <div className="text flex flex-col">
    	                                    <div className="caption text-xs lg:text-base">{t("theme-directory-title", "Theme directory")}</div>
    	                                    <div className="description text-xs opacity-50">{t("theme-directory-desc", "You can place all custom themes in this folder.")}</div>
    	                                </div>
    	                                <div className="ml-auto flex gap-1 lg:gap-4"> <button id="action-btn" title={t("button-open-file", "Open")} className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => window.electron?.openThemesFolder?.()}>{t("button-open-file", "Open")}</button> </div>
    	                            </div>
    	                            <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
    	                                <div className="text flex flex-col">
    	                                    <div className="caption text-xs lg:text-base">{t("theme-reset-layout-title", "Reset layout")}</div>
    	                                    <div className="description text-xs opacity-50">{t("theme-reset-layout-desc", "This will reset all layout-related settings to their defaults.")}</div>
    	                                </div>
    	                                <div className="ml-auto flex gap-1 lg:gap-4"> <button
                                        id="action-btn"
                                        title={t("settings-reset-short", "Reset")}
                                        className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                                        onClick={() => {
                                          
                                          document.getElementById('synapse-theme')?.remove()

                                          
                                          const existing = document.getElementById('reset-styles')
                                          if (existing) existing.remove()
                                          const link = document.createElement('link')
                                          link.id = 'reset-styles'
                                          link.rel = 'stylesheet'
                                          link.href = '/src/styles/reset.scss?t=' + Date.now() // cache-bust
                                          document.head.appendChild(link)

                                          
                                          const navbar = document.querySelector('.hw-navigationbar')
                                          if (navbar) {
                                            navbar.style.removeProperty('margin-left')
                                            navbar.style.removeProperty('margin-right')
                                            navbar.style.removeProperty('justify-content')
                                            navbar.style.removeProperty('align-items')
                                            navbar.style.removeProperty('position')
                                            navbar.style.removeProperty('left')
                                            navbar.style.removeProperty('right')
                                            navbar.style.removeProperty('top')
                                            navbar.style.removeProperty('transform')
                                          }

                                          
                                          applyTheme(themeMap[selectedTheme])
                                        }}
                                      >
                                        {t("settings-reset-short", "Reset")}
                                      </button>
                                      </div>
    	                            </div>
    	                        </div>
    	                    </div>
    	                </div>
    	            </div>
    	        </div> {/* }/ Plugin page */} <div className={pageClass('plugins')}>
    	            <div className="hw-multimenu flex h-full max-h-full w-full overflow-hidden min-h-0">
    	                <div className="list z-10 flex flex-col border-r lg:w-1/5">
    	                    <div className="entry group flex items-center border-b py-2 px-3 lg:gap-2">
    	                        <iconify-icon icon="heroicons:puzzle-piece-solid" className="flex items-center justify-center text-xl opacity-50"></iconify-icon>
    	                        <div className="caption hidden lg:flex opacity-50">{t("category-general-options", "General options")}</div>
    	                    </div>
                            {enablePlugins && plugins.map(plugin => (
                                <div key={plugin.id} className="entry group flex items-center border-b py-2 px-3 lg:gap-2">
                                    <iconify-icon icon={plugin.icon || 'fluent:puzzle-piece-20-filled'} className="flex items-center justify-center text-xl opacity-50"></iconify-icon>
                                    <div className="caption hidden lg:flex opacity-50 truncate">{plugin.name}</div>
                                    {pluginEnabled[plugin.id] && <div className="ml-auto w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--hw-primary, #0369a1)' }}></div>}
                                </div>
                            ))}
    	                </div>
    	                <div className="flex max-h-full grow flex-col">
    	                    <div className="pages flex grow flex-col overflow-hidden">
    	                    <div className="page flex grow flex-col overflow-y-auto">
                                <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                    <iconify-icon icon="heroicons:puzzle-piece-solid" className="flex items-center justify-center"></iconify-icon> {t("category-general-options", "General options")}
                                </div>
                                <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                    <div className="text flex flex-col">
                                        <div className="caption text-xs lg:text-base">{t("plugins-enable-title", "Enable plugins")}</div>
                                        <div className="description text-xs opacity-50">{t("plugins-enable-desc", "Controls whether plugins are enabled. Turning this on may have risks!")}</div>
                                    </div>
                                    <div className="ml-auto">
                                        <div className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 rounded-full cursor-pointer border transition-colors duration-200 ease-in-out ${enablePlugins ? 'on' : ''}`} onClick={() => { if (!enablePlugins) setShowPluginWarning(true); else setEnablePlugins(false); }}>
                                            <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${enablePlugins ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                        </div>
                                    </div>
                                </div>
                                {enablePlugins && (() => {
                                    const cats = [...new Set(plugins.map(p => p.category || 'Uncategorized'))]
                                    return cats.map(cat => (
                                        <div key={cat}>
                                            <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                                <iconify-icon icon="heroicons:puzzle-piece-solid" className="flex items-center justify-center"></iconify-icon>
                                                {cat}
                                            </div>
                                            {plugins.filter(p => (p.category || 'Uncategorized') === cat).map(plugin => {
                                                const isOn = !!pluginEnabled[plugin.id]
                                                const togglePlugin = () => setPluginEnabled(prev => ({ ...prev, [plugin.id]: !prev[plugin.id] }))
                                                return (
                                                    <div key={plugin.id}>
                                                        <div className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                                            <div className="text flex flex-col">
                                                                <div className="caption text-xs lg:text-base">{plugin.name}{plugin.version && <span className="opacity-40 ml-1 text-xs">v{plugin.version}</span>}</div>
                                                                {(plugin.description || plugin.author) && <div className="description text-xs opacity-50">{plugin.description}{plugin.author && ` — by ${plugin.author}`}</div>}
                                                            </div>
                                                            <div className="ml-auto shrink-0">
                                                                <div className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 rounded-full cursor-pointer border transition-colors duration-200 ease-in-out ${isOn ? 'on' : ''}`} onClick={togglePlugin}>
                                                                    <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${isOn ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        {isOn && plugin.options && plugin.options.map(opt => {
                                                            const optKey = `${plugin.id}__${opt.id}`
                                                            const optOn = !!pluginOptions[optKey]
                                                            return (
                                                                <div key={opt.id} className="action-container flex w-full items-center pl-6 pr-2 py-1 lg:pl-8 lg:pr-3 lg:py-2">
                                                                    <div className="text flex flex-col">
                                                                        <div className="caption text-xs lg:text-base">{opt.name}</div>
                                                                        {opt.description && <div className="description text-xs opacity-50">{opt.description}</div>}
                                                                    </div>
                                                                    <div className="ml-auto shrink-0">
                                                                        <div className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 rounded-full cursor-pointer border transition-colors duration-200 ease-in-out ${optOn ? 'on' : ''}`} onClick={() => setPluginOptions(prev => ({ ...prev, [optKey]: !prev[optKey] }))}>
                                                                            <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${optOn ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    ))
                                })()}
    	                    </div>
    	                    </div>
    	                </div>
    	            </div>
              </div> {/* }/ Instance Settings page */} 
              <div className={pageClass('instances')}>
                    {!msConnected ? (
                      <div style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                        <div style={{ fontSize: '2em', opacity: 0.5 }}>Please open an instance to view settings.</div>
                      </div>
                    ) : (
                    <div className="hw-multimenu flex h-full max-h-full w-full overflow-hidden min-h-0">
                        <div className="list z-10 flex flex-col border-r lg:w-1/5">
                            <div title={t("category-ui", "UI")} className="entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2">
                                <iconify-icon icon="heroicons:server-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("category-ui", "UI")}</div>
                            </div>
                            <div title={t("category-misc", "Misc")} className="entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2">
                                <iconify-icon icon="heroicons:cog-8-tooth-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("category-misc", "Misc")}</div>
                            </div>
                            <div title={t("category-fps-unlocker", "FPS-Unlocker")} className="entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2">
                                <iconify-icon icon="heroicons:tv-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("category-fps-unlocker", "FPS-Unlocker")}</div>
                            </div>
                        </div>
                        <div className="flex max-h-full grow flex-col">
                            <div className="pages flex grow flex-col overflow-y-auto">
                                <div id="0" className="page">
                                    <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                        <iconify-icon icon="heroicons:server-solid" className="flex items-center justify-center undefined"></iconify-icon> {t("category-ui", "UI")}
                                    </div>
                                    {[
                                      { label: "Enable viewports", desc: "Enable off-window UI", val: instEnableViewports, set: setInstEnableViewports },
                                      { label: "Hide from OBS", desc: "Hide Synapse UI from OBS", val: instHideFromOBS, set: setInstHideFromOBS },
                                      { label: "Instance explorer", desc: "Enable instance explorer", val: instInstanceExplorer, set: setInstInstanceExplorer },
                                      { label: "Notify on dangerous script action", desc: "Sends a notification when a dangerous function call or property access is detected", val: instNotifyDangerousScript, set: setInstNotifyDangerousScript },
                                      { label: "Notify on Synapse script error", desc: "Sends notification whenever a Synapse script errors", val: instNotifyScriptError, set: setInstNotifyScriptError },
                                      { label: "Open decompiled code in external UI", desc: "Sends decompiler pseudocode to the external UI instead of displaying it internally", val: instOpenDecompiledExternal, set: setInstOpenDecompiledExternal },
                                      { label: "Output console", desc: "Enable output console", val: instOutputConsole, set: setInstOutputConsole },
                                      { label: "Script editor", desc: "Enable script editor", val: instScriptEditor, set: setInstScriptEditor },
                                      { label: "Scripts window", desc: "Enable scripts window", val: instScriptsWindow, set: setInstScriptsWindow }
                                    ].map((item, idx) => (
                                      <div key={idx} className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                          <div className="text flex flex-col">
                                              <div className="caption text-xs lg:text-base">{item.label}</div>
                                              <div className="description text-xs opacity-50">{item.desc}</div>
                                          </div>
                                          <div className="ml-auto flex gap-1 lg:gap-4">
                                            <div
                                              className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 cursor-pointer border transition-colors duration-200 ease-in-out ${item.val ? 'on' : ''}`}
                                              onClick={() => item.set(!item.val)}
                                              style={{ borderRadius: '12px' }}
                                            >
                                                <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${item.val ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                            </div>
                                          </div>
                                      </div>
                                    ))}

                                    <div className="category-label sticky top-0 z-10 mt-4 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                        <iconify-icon icon="heroicons:cog-8-tooth-solid" className="flex items-center justify-center undefined"></iconify-icon> {t("category-misc", "Misc")}
                                    </div>
                                    {[
                                      { label: "Anti-AFK", desc: "Disables disconnect after idling 20 minutes", val: instMiscAntiAFK, set: setInstMiscAntiAFK },
                                      { label: "Enable AutoExecute", desc: "Runs scripts within 'autoexec' folder upon instance creation and teleport", val: instMiscEnableAutoExecute, set: setInstMiscEnableAutoExecute },
                                    ].map((item, idx) => (
                                      <div key={`misc-${idx}`} className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                          <div className="text flex flex-col">
                                              <div className="caption text-xs lg:text-base">{item.label}</div>
                                              <div className="description text-xs opacity-50">{item.desc}</div>
                                          </div>
                                          <div className="ml-auto flex gap-1 lg:gap-4">
                                            <div
                                              className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 cursor-pointer border transition-colors duration-200 ease-in-out ${item.val ? 'on' : ''}`}
                                              onClick={() => item.set(!item.val)}
                                              style={{ borderRadius: '12px' }}
                                            >
                                                <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${item.val ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                            </div>
                                          </div>
                                      </div>
                                    ))}

                                    <div className="category-label sticky top-0 z-10 mt-4 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                        <iconify-icon icon="heroicons:tv-solid" className="flex items-center justify-center undefined"></iconify-icon> {t("category-fps-unlocker", "FPS-Unlocker")}
                                    </div>
                                    
                                    {[
                                      { label: "Enabled", desc: "Enable FPS unlocker", val: instFpsEnabled, set: setInstFpsEnabled }
                                    ].map((item, idx) => (
                                      <div key={`fps-main-${idx}`} className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                          <div className="text flex flex-col">
                                              <div className="caption text-xs lg:text-base">{item.label}</div>
                                              <div className="description text-xs opacity-50">{item.desc}</div>
                                          </div>
                                          <div className="ml-auto flex gap-1 lg:gap-4">
                                            <div
                                              className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 cursor-pointer border transition-colors duration-200 ease-in-out ${item.val ? 'on' : ''}`}
                                              onClick={() => item.set(!item.val)}
                                              style={{ borderRadius: '12px' }}
                                            >
                                                <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${item.val ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                            </div>
                                          </div>
                                      </div>
                                    ))}

                                    <div className={`transition-opacity duration-200 ${!instFpsEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
                                        <SettingsRow label="Current cap" description="Current FPS cap">
                                            <SliderInput min={30} max={1010} value={instFpsCap} onChange={setInstFpsCap} format={v => v > 1000 ? "Inf" : v} />
                                        </SettingsRow>

                                        {[
                                          { label: "Legacy Alt-Enter", desc: "Enables legacy Alt-Enter behavior (\"true fullscreen\")", val: instFpsLegacyAltEnter, set: setInstFpsLegacyAltEnter },
                                          { label: "No cap", desc: "Removes FPS cap", val: instFpsNoCap, set: setInstFpsNoCap },
                                          { label: "V-sync", desc: "Enable V-sync", val: instFpsVSync, set: setInstFpsVSync }
                                        ].map((item, idx) => (
                                          <div key={`fps-sub-${idx}`} className="action-container flex w-full items-center px-2 py-1 lg:px-3 lg:py-2">
                                              <div className="text flex flex-col">
                                                  <div className="caption text-xs lg:text-base">{item.label}</div>
                                                  <div className="description text-xs opacity-50">{item.desc}</div>
                                              </div>
                                              <div className="ml-auto flex gap-1 lg:gap-4">
                                                <div
                                                  className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 cursor-pointer border transition-colors duration-200 ease-in-out ${item.val ? 'on' : ''}`}
                                                  onClick={() => item.set(!item.val)}
                                                  style={{ borderRadius: '12px' }}
                                                >
                                                    <div className={`icon pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out ${item.val ? 'translate-x-6' : 'translate-x-1'}`}></div>
                                                </div>
                                              </div>
                                          </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                        )}
              </div>
               {/* }/ Editor page */} 
              <div className={pageClass('editor')}>
    	            <div className="editor-page flex h-full w-full flex-col overflow-hidden" style={{ flexDirection: sidebarPos === 0 ? 'row-reverse' : 'row' }}>
    	                <div ref={aiPanelRef} className="h-full overflow-hidden" style={{ position: 'relative', userSelect: 'auto', width: (aiFeatures && aiPanelOpen) ? `${aiPanelWidth}px` : '0', height: '100%', maxWidth: (aiFeatures && aiPanelOpen) ? '450px' : '0', minWidth: (aiFeatures && aiPanelOpen) ? '200px' : '0', boxSizing: 'border-box', flexShrink: 0, transition: 'width 200ms ease, max-width 200ms ease, min-width 200ms ease' }}>
    	                    <section className="ai-view relative flex h-full w-full max-w-full flex-col border-r">
    	                        {/* Settings popover */}
    	                        <div className={`absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border p-2 shadow-md transition-opacity hw-contextmenu ${showAiSettings ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'}`}>
    	                            <div className="mb-2 divide-y rounded-lg border" style={{ borderColor: 'var(--hw-border)', divideColor: 'var(--hw-border)' }}>
                                    <div
                                      className="entry flex items-center gap-2 px-2 py-1 first:rounded-t-lg last:rounded-b-lg active:opacity-50 cursor-pointer"
                                      onClick={() => { setShowSynapseKeyDialog(true); setShowAiSettings(false) }}
                                    >
                                        <iconify-icon icon="fluent:key-20-filled" className="flex items-center justify-center"></iconify-icon> {hasOpenAIKey ? 'Replace key' : 'Add key'}
                                    </div>
                                    <div
                                      className="entry flex items-center gap-2 px-2 py-1 first:rounded-t-lg last:rounded-b-lg active:opacity-50 cursor-pointer"
                                      onClick={() => {
                                        localStorage.removeItem('synapseai_key')
                                        localStorage.removeItem('synapseai_conversations')
                                        localStorage.removeItem('synapseai_chat_history')
                                        localStorage.removeItem('synapseai_settings')
                                        localStorage.removeItem('synapseai_context')
                                        setHasOpenAIKey(false)
                                        setAiMessagesSynced([])
                                        setAiView('menu')
                                        setShowAiSettings(false)
                                      }}
                                    >
                                      <iconify-icon icon="fluent:delete-20-filled" className="flex items-center justify-center"></iconify-icon> {t("ai-option-clear", "Clear conversations")}
                                    </div>
    	                            </div>
                                <div className="hw-dropdown min-w-[12rem] relative flex flex-col">
                                  <div
                                    className="selector flex items-center rounded-md px-2 py-1 border cursor-pointer"
                                    onClick={() => setAiModelDropdownOpen(!aiModelDropdownOpen)}
                                  >
                                    <div className="dropdown-entry p-1">Synapse AI</div>
                                    <iconify-icon
                                      icon="heroicons:chevron-down"
                                      className="flex items-center justify-center ml-auto transition-transform"
                                      style={{ transform: aiModelDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                                    ></iconify-icon>
                                  </div>
                                  <div className={`list z-10 flex-col absolute top-[calc(100%_+_0.5rem)] max-h-[50vh] overflow-y-auto w-full rounded-md border ${aiModelDropdownOpen ? 'flex' : 'hidden'}`}>
                                    <div className="opacity-70 active:opacity-50 hover:opacity-100 highlight cursor-pointer" onClick={() => setAiModelDropdownOpen(false)}>
                                      <div className="dropdown-entry p-1">Synapse AI</div>
                                    </div>
                                    <div className="opacity-70 active:opacity-50 hover:opacity-100 cursor-pointer" onClick={() => setAiModelDropdownOpen(false)}>
                                      <div className="dropdown-entry p-1">Syn-Chan</div>
                                    </div>
                                  </div>
                                </div>
    	                        </div>

                              {/* No key warning */}
                              {!hasOpenAIKey && (
                                <a
                                  href="https://console.groq.com/keys"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="cursor-pointer bg-orange-700 p-2 text-center text-xs text-white underline block hover:bg-orange-800 transition-colors"
                                >
                                  A Groq API key is necessary to use SynapseAI.
                                </a>
                              )}

                              {/* MENU VIEW */}
                              {aiView === 'menu' && (
    	                        <div className="flex grow flex-col gap-2 overflow-y-scroll p-2">
    	                            <div className="hw-list rounded-md border">
    	                                <div className="caption flex items-center">
    	                                    <h1 className="flex items-center gap-2 py-1 pl-2">
    	                                        <iconify-icon icon="fluent:bot-20-filled" className="flex items-center justify-center"></iconify-icon> Chat with SynapseAI
    	                                    </h1>
    	                                    <div
                                            className="ml-auto rounded-tr-md border-l px-2 py-1 active:opacity-50 cursor-pointer hw-button"
                                            style={{ borderColor: 'var(--hw-border)', borderRadius: '0 0.375rem 0 0', border: 'none', borderLeft: '1px solid var(--hw-border)' }}
                                            onClick={() => { if (hasOpenAIKey) setAiView('chat'); else setShowSynapseKeyDialog(true) }}
                                          >Chat</div>
    	                                </div>
    	                                <div className="value p-2 text-sm border-t" style={{ borderColor: 'var(--hw-border)' }}>Talk with SynapseAI to get assistance with your script.</div>
    	                            </div>
    	                            <div className={`hw-list rounded-md border ${!hasOpenAIKey ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>
    	                                <div className="caption flex items-center">
    	                                    <h1 className="flex items-center gap-2 py-1 pl-2">
    	                                        <iconify-icon icon="fluent:point-scan-24-filled" className="flex items-center justify-center"></iconify-icon> {t("ui-explain-code", "Explain code")}
    	                                    </h1>
    	                                    <div className="ml-auto rounded-tr-md border-l px-2 py-1 active:opacity-50 hw-button" style={{ borderColor: 'var(--hw-border)', borderRadius: '0 0.375rem 0 0', border: 'none', borderLeft: '1px solid var(--hw-border)' }} onClick={explainCode}>{t("ui-apply", "Apply")}</div>
    	                                </div>
    	                                <div className="value p-2 text-sm border-t" style={{ borderColor: 'var(--hw-border)' }}>Add comments explaining what the code is doing.</div>
    	                            </div>
    	                            <div className={`hw-list rounded-md border ${!hasOpenAIKey ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>
    	                                <div className="caption flex items-center">
    	                                    <h1 className="flex items-center gap-2 py-1 pl-2">
    	                                        <iconify-icon icon="fluent:rename-20-filled" className="flex items-center justify-center"></iconify-icon> {t("ui-rename-variables", "Rename variables")}
    	                                    </h1>
    	                                    <div className="ml-auto rounded-tr-md border-l px-2 py-1 active:opacity-50 hw-button" style={{ borderColor: 'var(--hw-border)', borderRadius: '0 0.375rem 0 0', border: 'none', borderLeft: '1px solid var(--hw-border)' }} onClick={renameVariables}>{t("ui-apply", "Apply")}</div>
    	                                </div>
    	                                <div className="value p-2 text-sm border-t" style={{ borderColor: 'var(--hw-border)' }}>{t("ui-rename-desc", "Rename variables to names that are easier to understand.")}</div>
    	                            </div>
    	                        </div>
                              )}

                              {/* CHAT VIEW */}
                              {aiView === 'chat' && (
                                <div className="flex grow flex-col overflow-hidden">
                                  <button
                                    className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default m-2"
                                    onClick={() => { setAiView('menu'); setAiMessagesSynced([]) }}
                                  >
                                    <iconify-icon icon="fluent:arrow-hook-down-left-24-regular" className="flex items-center justify-center"></iconify-icon> Return to menu
                                  </button>
                                  <div className="flex grow flex-col gap-2 overflow-y-scroll p-2">
                                    {parsedAiMessages.map((msg, i) => (
                                      <div key={i} className={`flex gap-2 ${msg.role === 'assistant' ? '' : 'flex-row-reverse'}`}>
                                        <div className={`flex h-8 min-h-[2rem] w-8 min-w-[2rem] items-center justify-center rounded-full p-1 text-lg flex-shrink-0 ai-message-bubble rounded-full ${msg.role === 'user' ? 'user' : ''}`}>
                                          <iconify-icon icon={msg.role === 'assistant' ? 'fluent:bot-20-filled' : 'fluent:person-20-filled'} className="flex items-center justify-center"></iconify-icon>
                                        </div>
                                        <div className="flex flex-col gap-1 max-w-[85%]">
                                          {msg.segments.map((seg, j) =>
                                            seg.type === 'code' ? (
                                              <div key={j} className="ai-code-block flex flex-col rounded-md overflow-hidden border">
                                                <div className="header flex items-center justify-between px-2 py-0.5 text-xs">
                                                  <span>{seg.lang || 'lua'}</span>
                                                  <div className="flex gap-1">
                                                    <button
                                                      className="hw-button relative flex select-none items-center justify-center gap-1 rounded px-1.5 py-0.5 cursor-pointer text-xs"
                                                      onClick={() => copyCodeToClipboard(seg.content)}
                                                      title="Copy to Clipboard"
                                                    >
                                                      <iconify-icon icon="fluent:copy-20-regular"></iconify-icon>
                                                    </button>
                                                    <button
                                                      className="hw-button relative flex select-none items-center justify-center gap-1 rounded px-1.5 py-0.5 cursor-pointer text-xs"
                                                      onClick={() => insertCodeAtCursor(seg.content)}
                                                      title="Insert at Cursor"
                                                    >
                                                      <iconify-icon icon="fluent:text-cursor-20-regular"></iconify-icon>
                                                    </button>
                                                    <button
                                                      className="hw-button relative flex select-none items-center justify-center gap-1 rounded px-1.5 py-0.5 cursor-pointer text-xs"
                                                      onClick={() => applyCodeToEditor(seg.content)}
                                                      title="Replace All"
                                                    >
                                                      <iconify-icon icon="fluent:arrow-replace-20-regular"></iconify-icon>
                                                    </button>
                                                  </div>
                                                </div>
                                                <pre className="p-2 text-xs overflow-x-auto whitespace-pre-wrap font-mono" style={{ color: 'var(--hw-green, #4ade80)' }}>{seg.content}</pre>
                                              </div>
                                            ) : (
                                              <div key={j} className={`ai-message-bubble rounded-md p-2 text-xs whitespace-pre-wrap ${msg.role === 'user' ? 'user' : ''}`}>{seg.content}</div>
                                            )
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                    {aiLoading && (
                                      <div className="flex gap-2 flex-row-reverse">
                                        <div className="flex h-8 min-h-[2rem] w-8 min-w-[2rem] items-center justify-center rounded-full p-1 text-lg flex-shrink-0 ai-message-bubble rounded-full">
                                          <iconify-icon icon="fluent:bot-20-filled" className="flex items-center justify-center"></iconify-icon>
                                        </div>
                                        <div className="flex flex-col rounded-md p-2 text-xs opacity-50 italic ai-message-bubble">
                                          Thinking...
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

    	                        {/* Input bar */}
    	                        <div className="ai-input-area z-10 flex items-center justify-center border-t py-1 pl-2 gap-1 pr-2">
    	                            <div className="flex items-center justify-center text-xl active:opacity-50 cursor-pointer hover:opacity-100 opacity-50 transition-opacity" onClick={() => setShowAiSettings(v => !v)} title={t("page-settings", "Settings")}>
    	                                <iconify-icon icon="fluent:settings-16-filled" className="flex items-center justify-center"></iconify-icon>
    	                            </div>
                                  <div
                                      className={`flex items-center justify-center text-xl active:opacity-50 cursor-pointer hover:bg-white/10 rounded p-0.5 ${aiStreamToEditor ? 'text-green-400' : 'opacity-50'}`}
                                      onClick={() => setAiStreamToEditor(v => !v)}
                                      title={aiStreamToEditor ? "Streaming to Editor" : "Chat Only (Click to toggle)"}
                                  >
                                      <iconify-icon icon="fluent:text-cursor-20-filled" className="flex items-center justify-center"></iconify-icon>
                                  </div>
    	                            <div className={`hw-textbox rounded-md px-2 py-1 h-full w-full ${aiView !== 'chat' ? 'pointer-events-none opacity-50' : ''}`}>
    	                                <div className="inner flex items-center gap-2">
    	                                    <iconify-icon icon="fluent:chat-empty-12-filled" className="flex items-center justify-center ml-1"></iconify-icon>
    	                                    <input
    	                                      className="w-full border-none bg-transparent text-inherit outline-none"
    	                                      type="text"
    	                                      placeholder={aiStreamToEditor ? "Describe what to write..." : "Send message..."}
    	                                      ref={aiInputRef}
    	                                      onKeyDown={e => { if (e.key === 'Enter') sendAiMessage() }}
    	                                      disabled={aiLoading || aiView !== 'chat'}
    	                                    />
    	                                </div>
    	                            </div>
    	                        </div>
    	                    </section>
    	                    <div>
    	                        <div>
                                <div
                                    style={{ position: 'absolute', userSelect: 'none', width: '10px', height: '100%', top: '0px', left: '-5px', cursor: 'col-resize' }}
                                    onMouseDown={(e) => {
                                        e.preventDefault()
                                        const el = aiPanelRef.current
                                        const startX = e.clientX
                                        const startW = el.offsetWidth
                                        el.style.transition = 'none'
                                        const onMove = (ev) => {
                                          const w = Math.min(450, Math.max(200, startW - (ev.clientX - startX)))
                                          el.style.width = w + 'px'
                                          el.style.minWidth = w + 'px'
                                          el.style.maxWidth = w + 'px'
                                        }
                                        const onUp = () => {
                                          el.style.transition = ''
                                          setAiPanelWidth(el.offsetWidth)
                                          window.removeEventListener('mousemove', onMove)
                                          window.removeEventListener('mouseup', onUp)
                                        }
                                        window.addEventListener('mousemove', onMove)
                                        window.addEventListener('mouseup', onUp)
                                    }}
                                ></div>
                                <div
                                    style={{ position: 'absolute', userSelect: 'none', width: '10px', height: '100%', top: '0px', cursor: 'col-resize', right: '-5px' }}
                                    onMouseDown={(e) => {
                                        e.preventDefault()
                                        const el = aiPanelRef.current
                                        const startX = e.clientX
                                        const startW = el.offsetWidth
                                        el.style.transition = 'none'
                                        const onMove = (ev) => {
                                          const w = Math.min(450, Math.max(200, startW + (ev.clientX - startX)))
                                          el.style.width = w + 'px'
                                          el.style.minWidth = w + 'px'
                                          el.style.maxWidth = w + 'px'
                                        }
                                        const onUp = () => {
                                          el.style.transition = ''
                                          setAiPanelWidth(el.offsetWidth)
                                          window.removeEventListener('mousemove', onMove)
                                          window.removeEventListener('mouseup', onUp)
                                        }
                                        window.addEventListener('mousemove', onMove)
                                        window.addEventListener('mouseup', onUp)
                                    }}
                                ></div>
                            </div>
    	                    </div>
    	                </div>
    	                <div className="editor-view flex h-full grow w-0" style={{ flexDirection: editorStyle === 0 ? 'column' : 'column-reverse' }}>
                        <div className="tabs-container flex w-full items-center overflow-y-scroll border-b">
                          <div className="tabs flex">
                            {tabs.map(tab => (
                              <TabItem
                                key={tab.id}
                                tab={tab}
                                isActive={activeTab === tab.id}
                                compactTabs={compactTabs}
                                isPinned={pinnedTabs.has(tab.id)}
                                isAutoExecute={autoExecuteTabs.has(tab.id)}
                                tabIcon={tabIcons[tab.id]}
                                tabsLength={tabs.length}
                                onActivate={() => setActiveTab(tab.id)}
                                onClose={() => closeTab(tab.id)}
                                onContextMenu={(e) => { e.preventDefault(); openTabContextMenu({ x: e.clientX, y: e.clientY, tabId: tab.id }) }}
                              />
                            ))}
                          </div>
                          <div
                            className="add-tab flex h-6 w-8 items-center justify-center opacity-50 transition hover:opacity-100 active:opacity-50"
                            onClick={addTab}
                          >
                            <iconify-icon icon="fluent:add-20-filled" className="flex items-center justify-center undefined"></iconify-icon>
                          </div>
                        </div>
    	                    <div className="main-container relative grow" style={{ minHeight: 0 }}>
                            {displayInfoArea && (
                              <div className="absolute bottom-0 left-0 right-0 z-10 flex items-center gap-2 border-t px-2 py-0.5 text-xs opacity-60" style={{ height: '1.5rem' }}>
                                <span>Lua</span>
                                {aiLoading && (
                                  <span className="flex items-center gap-1 text-purple-400 opacity-100" style={{ animation: 'pulse 1s infinite' }}>
                                    <iconify-icon icon="fluent:bot-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    SynapseAI is writing...
                                  </span>
                                )}
                                <span className="ml-auto">Ln 1, Col 1</span>
                              </div>
                            )}
                            <div className="editor absolute h-full w-full opacity-100">
                              {tabs.map(tab => (
                                <div
                                  key={tab.id}
                                  style={{ display: tab.id === activeTab ? 'block' : 'none', height: '100%', width: '100%' }}
                                >
                                  <Editor
                                    height="100%"
                                    width="100%"
                                    defaultLanguage="lua"
                                    theme="synapse"
                                    defaultValue={tab.content || ''}
                                    onMount={(editor) => {
                                      editorsRef.current[tab.id] = editor
                                      modelsRef.current[tab.id] = editor.getModel()
                                      editor.onDidChangeModelContent(() => {
                                        if (!isProgrammaticEditRef.current) {
                                          lastTypedAtRef.current = Date.now()
                                        }
                                      })
                                    }}
                                    options={editorOptions}
                                  />
                                </div>
                              ))}
                            </div>
                              </div>


    	                        <div id="actions" className={`action-bar box-border flex h-12 w-full items-center border-t p-1 ${actionBarPos === 0 ? 'flex-row' : 'flex-row-reverse'}`}>
                                  {msConnected && (
                                    <div className="items-center h-full gap-1 md:flex hidden pl-1 pr-0">
                                      <div>
                                        <div
                                          className="target flex items-center h-2/3 px-2 aspect-square rounded-3xl whitespace-nowrap shadow-md text-[0] hover:text-xs hover:w-fit hover:brightness-75 hover:aspect-auto active:brightness-50 cursor-pointer"
                                          style={{backgroundColor: 'rgb(255, 255, 255)'}}
                                          onContextMenu={(e) => { e.preventDefault(); openTargetContextMenu({ x: e.clientX, y: e.clientY }) }}
                                          title="Right-click for options"
                                        >
                                          <div className="text invert">PID {msPid || '—'}</div>
                                        </div>
                                      </div>
                                    </div>
                                  )}
    	                            <div className="flex gap-1 px-1">
                                    <div
                                      className="connection-toggle group flex items-center justify-center text-xl cursor-pointer"
                                      title={
                                        !injectionEnabled
                                          ? 'Auto-injection disabled — click to enable'
                                          : msConnected
                                            ? `Connected to PID ${msPid} — click to disable injection`
                                            : msConnecting
                                              ? 'Scanning for MacSploit...'
                                              : msNotFound
                                                ? 'MacSploit not found — make sure it\'s running, then wait for retry'
                                                : 'Waiting for MacSploit...'
                                      }
                                      onClick={toggleInjection}
                                    >
                                      {msConnecting ? (
                                        <iconify-icon icon="svg-spinners:ring-resize" className="flex items-center justify-center"></iconify-icon>
                                      ) : (
                                        <iconify-icon
                                          icon={injectionEnabled ? "fluent:plug-connected-20-filled" : "fluent:plug-disconnected-20-filled"}
                                          className={`flex items-center justify-center transition-opacity ${injectionEnabled ? 'opacity-100' : 'opacity-30'}`}
                                          style={{ color: injectionEnabled ? '#4ade80' : 'inherit' }}
                                        ></iconify-icon>
                                      )}
                                    </div>
                                      <div
                                        id="console-icon"
                                        title="Open console"
                                        className="flex items-center justify-center cursor-pointer"
                                        onClick={() => window.electron?.openConsole?.()}
                                      >
                                        <iconify-icon
                                          icon="fluent:pulse-square-20-regular"
                                          className="flex items-center justify-center action-button text-2xl transition"
                                        ></iconify-icon>
                                      </div>
    	                                <div id="documentation-icon" title="Open documentation" className="flex items-center justify-center cursor-pointer" onClick={() => window.open('https://actualmasteroogway.github.io/synapse-x-documentation/', '_blank')}>
    	                                    <iconify-icon icon="fluent:search-square-20-regular" className="flex items-center justify-center action-button text-2xl transition"></iconify-icon>
    	                                </div>
    	                                <div id="aihelp-menu" className={`flex items-center justify-center cursor-pointer ${aiPanelOpen ? 'opacity-100' : ''}`} title={aiPanelOpen ? "Hide SynapseAI" : "Show SynapseAI"} onClick={() => setAiPanelOpen(v => !v)}>
    	                                    <iconify-icon icon="fluent:bot-20-filled" className="flex items-center justify-center action-button text-2xl transition"></iconify-icon>
    	                                </div>
    	                            </div>
    	                            <div className="hidden h-full items-center gap-1 md:flex pr-1 pl-0"></div>
                                <div className={`action-list flex items-center gap-1 ${actionBarPos === 0 ? 'mr-0 ml-auto' : 'ml-0 mr-auto'}`}>
                                  <button
                                    id="execute-button"
                                    className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md cursor-default ${!msConnected ? 'pointer-events-none opacity-50' : ''} ${compactButtons ? 'p-1' : 'px-2 py-1'}`}
                                    onClick={() => executeTab(activeTab)}
                                    disabled={!msConnected}
                                  >
                                    <iconify-icon icon="fluent:play-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    {!compactButtons && (uiOverrides.execute || t("button-execute", "Execute"))}
                                  </button>
                                  <button
                                    id="clear-button"
                                    className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md cursor-default ${compactButtons ? 'p-1' : 'px-2 py-1'}`}
                                    onClick={() => {
                                      const editor = editorsRef.current[activeTab]
                                      if (!editor) return
                                      editor.executeEdits('clear', [{ range: editor.getModel().getFullModelRange(), text: '' }])
                                      editor.setPosition({ lineNumber: 1, column: 1 })
                                      editor.focus()
                                    }}
                                  >
                                    <iconify-icon icon="fluent:eraser-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    {!compactButtons && (uiOverrides.clear || t("button-clear", "Clear"))}
                                  </button>
                                  <button id="openf-button" className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md cursor-default ${compactButtons ? 'p-1' : 'px-2 py-1'}`}>
                                    <iconify-icon icon="fluent:document-arrow-up-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    {!compactButtons && (uiOverrides.open || t("button-open-file", "Open"))}
                                  </button>
                                  <button
                                    id="executef-button"
                                    className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md cursor-default ${!msConnected ? 'pointer-events-none opacity-50' : ''} ${compactButtons ? 'p-1' : 'px-2 py-1'}`}
                                    disabled={!msConnected}
                                    onClick={async () => {
                                      const path = await window.electron?.selectFile?.()
                                      if (path) executePath(path)
                                    }}
                                  >
                                    <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    {!compactButtons && (uiOverrides.execute || t("button-execute", "Execute"))}
                                  </button>
                                  <button id="savef-button" className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md cursor-default ${compactButtons ? 'p-1' : 'px-2 py-1'}`} onClick={async () => {
                                      const tabId = activeTabRef.current
                                      const tab = tabsRef.current.find(t => t.id === tabId)
                                      const code = modelsRef.current[tabId]?.getValue() ?? ''
                                      if (tab?.filePath) {
                                        window.electron?.saveFile?.(tab.filePath, code)
                                      } else {
                                        const path = await window.electron?.saveFileDialog?.(tab?.title ?? 'script.lua')
                                        if (path) {
                                          setTabs(prev => prev.map(t => t.id === tabId ? { ...t, filePath: path, title: path.split('/').pop() } : t))
                                          window.electron?.saveFile?.(path, code)
                                        }
                                      }
                                    }}>
                                    <iconify-icon icon="fluent:save-20-filled" className="flex items-center justify-center"></iconify-icon>
                                    {!compactButtons && (uiOverrides.save || t("button-save-file", "Save"))}
                                  </button>
                                </div>
    	                        </div>

    	                </div>
                    <div
                    ref={sidebarRef}
                    className="h-full"
                    style={{
                      position: 'relative',
                      userSelect: 'auto',
                      width: hideSidebar ? '0px' : `${sidebarWidth}px`,
                      maxWidth: hideSidebar ? '0px' : '600px',
                      minWidth: hideSidebar ? '0px' : '150px',
                      height: '100%',
                      boxSizing: 'border-box',
                      flexShrink: 0,
                      overflow: 'hidden',
                      transition: hideSidebar ? 'width 0.2s ease, max-width 0.2s ease' : 'none',
                    }}
                  >
                    <div className={`sidebar h-full border-l ${hideSidebar ? 'hidden' : ''}`}>
                      <div className="tree flex h-full flex-col gap-0.5">
                        <div className="hw-textbox rounded-md px-2 py-1">
                          <div className="inner flex items-center gap-2">
                            <iconify-icon icon="heroicons:magnifying-glass" className="flex items-center justify-center"></iconify-icon>
                            <input 
                              className="w-full border-none bg-transparent text-inherit outline-none" 
                              type="text" 
                              placeholder="Search files..."
                              value={fileSearch}
                              onChange={(e) => setFileSearch(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto">
                          <div className="module-caption group sticky top-0 z-10 flex items-center border-y p-0.5">
                            <iconify-icon
                              icon="heroicons:chevron-down"
                              className="flex items-center justify-center chevron text-[0] opacity-50 transition-all hover:opacity-100 group-hover:text-base cursor-pointer"
                              style={{ transform: fsOpen ? 'rotate(0deg)' : 'rotate(180deg)' }}
                              onClick={() => setFsOpen(!fsOpen)}
                            ></iconify-icon>
                            <div className="text text-base">
                              <div className="flex items-center gap-1 text-blue-400">
                                <iconify-icon icon="fluent:hard-drive-20-filled" className="flex items-center justify-center text-lg"></iconify-icon>{t("sidebar-files", "Local Filesystem")}</div>
                            </div>
                          </div>
                          <div className="module w-full overflow-x-hidden">
                            {fsOpen && directories.map(dir => (
                              <DirTree key={dir} dirPath={dir} onContextMenu={openContextMenu} folderColors={folderColors} search={deferredFileSearch} />
                            ))}
                          </div>

                          <div className="module-caption group sticky top-0 z-10 flex items-center border-y p-0.5">
                            <iconify-icon
                              icon="heroicons:chevron-down"
                              className="flex items-center justify-center chevron text-[0] opacity-50 transition-all hover:opacity-100 group-hover:text-base cursor-pointer"
                              style={{ transform: bookmarksOpen ? 'rotate(0deg)' : 'rotate(180deg)' }}
                              onClick={() => setBookmarksOpen(!bookmarksOpen)}
                            ></iconify-icon>
                            <div className="text text-base">
                              <div className="flex items-center gap-1 text-yellow-400">
                                <iconify-icon icon="fluent:bookmark-20-filled" className="flex items-center justify-center text-lg"></iconify-icon> Bookmarks
                              </div>
                            </div>
                            <div className="actions ml-auto mr-1 flex text-base">
                              <div className="active:opacity-50 cursor-pointer" onClick={() => setShowAddBookmark(true)}>
                                <iconify-icon icon="fluent:add-20-filled" className="flex items-center justify-center button"></iconify-icon>
                              </div>
                            </div>
                          </div>

                          <BookmarksSidebarModule />

                          <div className="module-caption group sticky top-0 z-10 flex items-center border-y p-0.5">
                            <iconify-icon
                              icon="heroicons:chevron-down"
                              className="flex items-center justify-center chevron text-[0] opacity-50 transition-all hover:opacity-100 group-hover:text-base cursor-pointer"
                              style={{ transform: gistsOpen ? 'rotate(0deg)' : 'rotate(180deg)' }}
                              onClick={() => setGistsOpen(!gistsOpen)}
                            ></iconify-icon>
                            <div className="text text-base">
                              <div className="flex items-center gap-1 text-green-400">
                                <iconify-icon icon="ci:github" className="flex items-center justify-center text-lg"></iconify-icon>{t("sidebar-gists", "GitHub Gists")}</div>
                            </div>
                            <div className="actions ml-auto mr-1 flex text-base gap-1">
                              {githubPAT && (
                                <div className="active:opacity-50 cursor-pointer opacity-50 hover:opacity-100" title="Clear PAT / logout"
                                  onClick={() => { localStorage.removeItem('githubPAT'); setGithubPAT(''); setGists([]); setGistsError(null) }}>
                                  <iconify-icon icon="fluent:sign-out-20-filled" className="flex items-center justify-center button"></iconify-icon>
                                </div>
                              )}
                              <div className="active:opacity-50 cursor-pointer" title={githubPAT ? 'Refresh gists' : 'Connect GitHub'}
                                onClick={() => { if (githubPAT) fetchGists(githubPAT); else setShowGithubDialog(true) }}>
                                <iconify-icon icon="fluent:arrow-clockwise-20-filled" className="flex items-center justify-center button"></iconify-icon>
                              </div>
                            </div>
                          </div>
                          <div className="module w-full overflow-x-hidden">
                            {gistsOpen && (
                              gistsLoading ? (
                                <div className="flex items-center gap-2 px-2 py-1 text-xs opacity-50">
                                  <iconify-icon icon="svg-spinners:ring-resize" className="flex items-center justify-center"></iconify-icon> Loading gists...
                                </div>
                              ) : gistsError ? (
                                <div className="px-2 py-1 text-xs text-red-400">{gistsError}</div>
                              ) : !githubPAT ? (
                                <div className="px-2 py-1 text-xs opacity-40 italic cursor-pointer hover:opacity-70" onClick={() => setShowGithubDialog(true)}></div>
                              ) : gists.length === 0 ? (
                                <div className="px-2 py-1 text-xs opacity-40 italic">No gists found</div>
                              ) : gists.map(gist => {
                                const firstName = Object.keys(gist.files)[0]
                                const desc = gist.description || firstName
                                return (
                                  <div key={gist.id} className="node-caption group flex items-center py-0.5 pl-1 opacity-70 hover:opacity-100 active:opacity-50 cursor-pointer" title={desc} onClick={() => openGistInTab(gist)}>
                                    <iconify-icon icon="fluent:document-20-filled" className="flex items-center justify-center w-4 min-w-[1rem]" style={{ color: 'rgb(74, 222, 128)' }}></iconify-icon>
                                    <div className="ml-2 overflow-ellipsis whitespace-nowrap text-xs">{desc}</div>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Single drag handle on the left edge */}
                    <div
                      style={{
                        position: 'absolute',
                        userSelect: 'none',
                        width: '8px',
                        height: '100%',
                        top: 0,
                        left: 0,
                        cursor: 'col-resize',
                        zIndex: 10,
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        const startX = e.clientX
                        const startW = sidebarRef.current.offsetWidth
                        const onMove = (ev) => {
                          
                          const delta = startX - ev.clientX
                          const newW = Math.min(600, Math.max(150, startW + delta))
                          sidebarRef.current.style.width = newW + 'px'
                        }
                        const onUp = () => {
                          setSidebarWidth(sidebarRef.current.offsetWidth)
                          window.removeEventListener('mousemove', onMove)
                          window.removeEventListener('mouseup', onUp)
                        }
                        window.addEventListener('mousemove', onMove)
                        window.addEventListener('mouseup', onUp)
                      }}
                    />
                    </div>
    	            </div>
    	          </div>
    	        </div> {/* }/ Debug page */} <div className={pageClass('debug')}>
                    <div className="hw-multimenu flex max-h-full h-full w-full">
                        <div className="list flex flex-col lg:w-1/5 z-10">
                            <div title="Debug injector" onClick={() => scrollToDebug('debug-injector')} className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer 
               ${activeDebugTab === 'injector' ? 'select' : ''}`}>
                                <div className="text-xl w-6 flex justify-center opacity-50 group-hover:opacity-100 transition-opacity drop-shadow-md">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M11.828 2.25c-.916 0-1.699.663-1.85 1.567l-.091.549a.8.8 0 0 1-.517.608a8 8 0 0 0-.478.198a.8.8 0 0 1-.796-.064l-.453-.324a1.875 1.875 0 0 0-2.416.2l-.243.243a1.875 1.875 0 0 0-.2 2.416l.324.453a.8.8 0 0 1 .064.796a8 8 0 0 0-.198.478a.8.8 0 0 1-.608.517l-.55.092a1.875 1.875 0 0 0-1.566 1.849v.344c0 .916.663 1.699 1.567 1.85l.549.091c.281.047.508.25.608.517q.09.243.198.478a.8.8 0 0 1-.064.796l-.324.453a1.875 1.875 0 0 0 .2 2.416l.243.243c.648.648 1.67.733 2.416.2l.453-.324a.8.8 0 0 1 .796-.064q.235.107.478.198c.267.1.47.327.517.608l.092.55c.15.903.932 1.566 1.849 1.566h.344c.916 0 1.699-.663 1.85-1.567l.091-.549a.8.8 0 0 1 .517-.608a8 8 0 0 0 .478-.198a.8.8 0 0 1 .796.064l.453.324a1.875 1.875 0 0 0 2.416-.2l.243-.243c.648-.648.733-1.67.2-2.416l-.324-.453a.8.8 0 0 1-.064-.796q.107-.235.198-.478c.1-.267.327-.47.608-.517l.55-.091a1.875 1.875 0 0 0 1.566-1.85v-.344c0-.916-.663-1.699-1.567-1.85l-.549-.091a.8.8 0 0 1-.608-.517a8 8 0 0 0-.198-.478a.8.8 0 0 1 .064-.796l.324-.453a1.875 1.875 0 0 0-.2-2.416l-.243-.243a1.875 1.875 0 0 0-2.416-.2l-.453.324a.8.8 0 0 1-.796.064a8 8 0 0 0-.478-.198a.8.8 0 0 1-.517-.608l-.091-.55a1.875 1.875 0 0 0-1.85-1.566zM12 15.75a3.75 3.75 0 1 0 0-7.5a3.75 3.75 0 0 0 0 7.5" clipRule="evenodd"></path></svg>
                                </div>
                                <div className="caption lg:flex hidden opacity-50 transition-opacity group-active:opacity-50 group-hover:opacity-100">{t("ui-debug-injector", "Debug injector")}</div>
                            </div>
                            <div title="Instances and editor" onClick={() => scrollToDebug('debug-instances')} className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer 
               ${activeDebugTab === 'instances' ? 'select' : ''}`}>
                                <div className="text-xl w-6 flex justify-center opacity-50 group-hover:opacity-100 transition-opacity drop-shadow-md">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .913-.143" clipRule="evenodd"></path></svg>
                                </div>
                                <div className="caption lg:flex hidden opacity-50 transition-opacity group-active:opacity-50 group-hover:opacity-100">{t("ui-debug-instances", "Instances and editor")}</div>
                            </div>
                            <div title="Theme debugger" onClick={() => scrollToDebug('debug-themes')} className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer 
               ${activeDebugTab === 'themes' ? 'select' : ''}`}>
                                <div className="text-xl w-6 flex justify-center opacity-50 group-hover:opacity-100 transition-opacity drop-shadow-md">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M8.161 2.58a1.88 1.88 0 0 1 1.678 0l4.993 2.498L21.75 4.82v12.485c0 .71-.401 1.36-1.037 1.677l-4.875 2.437a1.88 1.88 0 0 1-1.676 0l-4.994-2.497l-3.868 1.935A1.875 1.875 0 0 1 2.25 19.18V6.695c0-.71.401-1.36 1.036-1.677zM9 6a.75.75 0 0 1 .75.75V15a.75.75 0 0 1-1.5 0V6.75A.75.75 0 0 1 9 6m6.75 3a.75.75 0 0 0-1.5 0v8.25a.75.75 0 0 0 1.5 0z" clipRule="evenodd"></path></svg>
                                </div>
                                <div className="caption lg:flex hidden opacity-50 transition-opacity group-active:opacity-50 group-hover:opacity-100">{t("ui-debug-themes", "Theme debugger")}</div>
                            </div>
                            <div title="Language editor" onClick={() => scrollToDebug('debug-lang')} className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer 
               ${activeDebugTab === 'lang' ? 'select' : ''}`}>
                                <div className="text-xl w-6 flex justify-center opacity-50 group-hover:opacity-100 transition-opacity drop-shadow-md">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="m10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a49 49 0 0 1 6-.371m0 0q1.681 0 3.334.114M9 5.25V3M14.51 7.614C11.176 10.658 7.69 15.08 3 17.502M12.334 5.364M4.745 13.86M10.156 12.128"></path></svg>
                                </div>
                                <div className="caption lg:flex hidden opacity-50 transition-opacity group-active:opacity-50 group-hover:opacity-100">Language editor</div>
                            </div>
                            <div title="Flags" onClick={() => scrollToDebug('debug-flags')} className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer 
               ${activeDebugTab === 'flags' ? 'select' : ''}`}>
                                <div className="text-xl w-6 flex justify-center opacity-50 group-hover:opacity-100 transition-opacity drop-shadow-md">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M3 2.25a.75.75 0 0 1 .75.75v.54l1.838-.46a9.75 9.75 0 0 1 6.725.738l.108.054A8.25 8.25 0 0 0 18 4.524l3.11-.732a.75.75 0 0 1 .917.81a47.8 47.8 0 0 0 .005 10.337a.75.75 0 0 1-.574.812l-3.114.733a9.75 9.75 0 0 1-6.594-.77l-.108-.054a8.25 8.25 0 0 0-5.69-.625l-2.202.55V21a.75.75 0 0 1-1.5 0V3A.75.75 0 0 1 3 2.25" clipRule="evenodd"></path></svg>
                                </div>
                                <div className="caption lg:flex hidden opacity-50 transition-opacity group-active:opacity-50 group-hover:opacity-100">Flags</div>
                            </div>
                        </div>

                        <div className="pages flex flex-col max-h-full overflow-y-auto grow relative min-h-0" ref={debugPagesRef} onScroll={handleDebugScroll}>
                              <div id="debug-injector" className="page">
                                <div className="category-label flex lg:gap-2 gap-1 items-center lg:p-2 p-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M11.828 2.25c-.916 0-1.699.663-1.85 1.567l-.091.549a.8.8 0 0 1-.517.608a8 8 0 0 0-.478.198a.8.8 0 0 1-.796-.064l-.453-.324a1.875 1.875 0 0 0-2.416.2l-.243.243a1.875 1.875 0 0 0-.2 2.416l.324.453a.8.8 0 0 1 .064.796a8 8 0 0 0-.198.478a.8.8 0 0 1-.608.517l-.55.092a1.875 1.875 0 0 0-1.566 1.849v.344c0 .916.663 1.699 1.567 1.85l.549.091c.281.047.508.25.608.517q.09.243.198.478a.8.8 0 0 1-.064.796l-.324.453a1.875 1.875 0 0 0 .2 2.416l.243.243c.648.648 1.67.733 2.416.2l.453-.324a.8.8 0 0 1 .796-.064q.235.107.478.198c.267.1.47.327.517.608l.092.55c.15.903.932 1.566 1.849 1.566h.344c.916 0 1.699-.663 1.85-1.567l.091-.549a.8.8 0 0 1 .517-.608a8 8 0 0 0 .478-.198a.8.8 0 0 1 .796.064l.453.324a1.875 1.875 0 0 0 2.416-.2l.243-.243c.648-.648.733-1.67.2-2.416l-.324-.453a.8.8 0 0 1-.064-.796q.107-.235.198-.478c.1-.267.327-.47.608-.517l.55-.091a1.875 1.875 0 0 0 1.566-1.85v-.344c0-.916-.663-1.699-1.567-1.85l-.549-.091a.8.8 0 0 1-.608-.517a8 8 0 0 0-.198-.478a.8.8 0 0 1 .064-.796l.324-.453a1.875 1.875 0 0 0-.2-2.416l-.243-.243a1.875 1.875 0 0 0-2.416-.2l-.453.324a.8.8 0 0 1-.796.064a8 8 0 0 0-.478-.198a.8.8 0 0 1-.517-.608l-.091-.55a1.875 1.875 0 0 0-1.85-1.566zM12 15.75a3.75 3.75 0 1 0 0-7.5a3.75 3.75 0 0 0 0 7.5" clipRule="evenodd"></path></svg> Debug injector
                                </div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">{t("ui-debug-path", "Debug injector path")}</div><div className="description text-xs opacity-50">@ </div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default ">{t("control-generic-browse", "Browse")}</button></div></div>
                              </div>
                              <div id="debug-instances" className="page">
                                <div className="category-label flex lg:gap-2 gap-1 items-center lg:p-2 p-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .913-.143" clipRule="evenodd"></path></svg> Instances and editor
                                </div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">{t("ui-open-diff", "Open sample diff tab")}</div><div className="description text-xs opacity-50">Open a differentiated tab. Experimental.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default " onClick={() => {
                                  const newId = nextTabIdRef.current++;
                                  setTabs(prev => [...prev, { id: newId, title: 'Debug Diff', content: 'print("just some text")\n\n-- Hello World\n\nprint("Some more text")' }]);
                                  setActiveTab(newId);
                                  setTimeout(() => {
                                    setActivePage('editor');
                                  }, 0);
                                }}>{t("button-open-file", "Open")}</button></div></div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Connect fake instance</div><div className="description text-xs opacity-50">This will connect an emulated instance.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default " onClick={() => {
                                  setMsConnecting(true);
                                  setTimeout(() => {
                                    setMsConnecting(false);
                                    setMsConnected(true);
                                    setMsPid(1337);
                                  }, 500);
                                }}>Connect</button></div></div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Run a contextual file</div><div className="description text-xs opacity-50">This will run a script with its filesystem context set to its parent directory.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default ">Open file</button></div></div>
                              </div>
                              <div id="debug-themes" className="page">
                                <div className="category-label flex lg:gap-2 gap-1 items-center lg:p-2 p-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M8.161 2.58a1.88 1.88 0 0 1 1.678 0l4.993 2.498L21.75 4.82v12.485c0 .71-.401 1.36-1.037 1.677l-4.875 2.437a1.88 1.88 0 0 1-1.676 0l-4.994-2.497l-3.868 1.935A1.875 1.875 0 0 1 2.25 19.18V6.695c0-.71.401-1.36 1.036-1.677zM9 6a.75.75 0 0 1 .75.75V15a.75.75 0 0 1-1.5 0V6.75A.75.75 0 0 1 9 6m6.75 3a.75.75 0 0 0-1.5 0v8.25a.75.75 0 0 0 1.5 0z" clipRule="evenodd"></path></svg> Theme debugger
                                </div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Default icons</div><div className="description text-xs opacity-50">Original icons used when theme does not provide any.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><div className="flex"><div title="folder"></div></div></div></div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Theme icons</div><div className="description text-xs opacity-50">Icons specified by theme. Red icons are missing.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><div className="flex"><div title="folder" style={{backgroundColor: 'transparent'}}></div></div></div></div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Show dialogs</div><div className="description text-xs opacity-50">Show a succession of random dialogs for testing dialog theming.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default " onClick={() => setShowTestDialog(true)}>Display</button></div></div>
                              </div>
                              <div id="debug-lang" className="page">
                                <div className="category-label flex lg:gap-2 gap-1 items-center lg:p-2 p-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="m10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a49 49 0 0 1 6-.371m0 0q1.681 0 3.334.114M9 5.25V3M14.51 7.614C11.176 10.658 7.69 15.08 3 17.502M12.334 5.364M4.745 13.86M10.156 12.128"></path></svg> Language editor
                                </div>
                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">Save language</div><div className="description text-xs opacity-50">Save the language file somewhere.</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none  cursor-default ">{t("button-save-file", "Save")}</button></div></div>
                                {Object.entries(uiStringInputs).map(([k, v]) => (
                                  <div key={k} style={{ display: 'flex', width: '100%' }}>
                                    <div style={{ width: '50%', fontFamily: 'monospace' }}>{k}</div>
                                    <div className="hw-textbox rounded-md px-2 py-1 ">
                                      <div className="flex items-center gap-2">
                                        <input
                                          className="bg-transparent border-none w-full text-inherit outline-none"
                                          value={v || defaultUiStrings[k] || k}
                                          onChange={(e) => setUiStringInputs(prev => ({ ...prev, [k]: e.target.value }))}
                                          placeholder={defaultUiStrings[k] || ''}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              <div id="debug-flags" className="page">
                                <div className="category-label flex lg:gap-2 gap-1 items-center lg:p-2 p-1">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d="M3 2.25a.75.75 0 0 1 .75.75v.54l1.838-.46a9.75 9.75 0 0 1 6.725.738l.108.054A8.25 8.25 0 0 0 18 4.524l3.11-.732a.75.75 0 0 1 .917.81a47.8 47.8 0 0 0 .005 10.337a.75.75 0 0 1-.574.812l-3.114.733a9.75 9.75 0 0 1-6.594-.77l-.108-.054a8.25 8.25 0 0 0-5.69-.625l-2.202.55V21a.75.75 0 0 1-1.5 0V3A.75.75 0 0 1 3 2.25" clipRule="evenodd"></path></svg> Flags
                                </div>

                                {Object.entries(debugFlags).map(([key, val]) => (
                                    <div key={key} className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">{key}</div><div className="description text-xs opacity-50">{key}</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><CB value={val} onChange={(newVal) => setDebugFlags({...debugFlags, [key]: newVal})} /></div></div>
                                ))}

                                <div className="action-container flex items-center w-full lg:px-3 lg:py-2 px-2 py-1"><div className="text flex flex-col"><div className="caption lg:text-base text-xs">debugMode</div><div className="description text-xs opacity-50">debugMode</div></div><div className="flex lg:gap-4 gap-1 ml-auto"><CB value={debugMode} onChange={setDebugMode} /></div></div>
                              </div>
                              <div style={{ height: '30vh', flexShrink: 0 }}></div>
                        </div>
                    </div>
</div>
                        <div className={pageClass('settings')}>
                        <div className="hw-multimenu flex h-full max-h-full w-full overflow-hidden min-h-0">
    	                    <div className="list z-10 flex flex-col border-r lg:w-1/5">
    	                        <div title={t("settings-appcategory", "Application")} 
                                  className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'appsettings' ? 'select' : ''}`}
                                  onClick={() => scrollToSettings('appsettings')}
                              >
    	                            <iconify-icon icon="fluent:wrench-20-filled" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                            <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("settings-appcategory", "Application")}</div>
    	                        </div>
    	                        <div title={t("page-editor", "Editor")} 
                                  className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-editor' ? 'select' : ''}`}
                                  onClick={() => scrollToSettings('settings-category-editor')}
                              >
    	                            <iconify-icon icon="fluent:code-20-filled" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                            <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("page-editor", "Editor")}</div>
    	                        </div>
    	                        <div title={t("settings-category-console", "Console")} 
                                  className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-console' ? 'select' : ''}`}
                                  onClick={() => scrollToSettings('settings-category-console')}
                              >
    	                            <iconify-icon icon="fluent:window-console-20-filled" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                            <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("settings-category-console", "Console")}</div>
    	                        </div>
    	                        <div title={t("settings-category-interface", "Layout")} 
                                  className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-interface' ? 'select' : ''}`}
                                  onClick={() => scrollToSettings('settings-category-interface')}
                              >
    	                            <iconify-icon icon="fluent:layer-diagonal-20-filled" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                            <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("settings-category-interface", "Layout")}</div>
    	                        </div>
    	                        <div title={t("settings-category-misc", "Miscellaneous")} 
                                  className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-misc' ? 'select' : ''}`}
                                  onClick={() => scrollToSettings('settings-category-misc')}
                              >
    	                            <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
    	                            <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("settings-category-misc", "Miscellaneous")}</div>
    	                        </div>
                              <div title="Explorer"
                                      className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-explorer' ? 'select' : ''}`}
                                      onClick={() => scrollToSettings('settings-category-explorer')}
                                  >
                                  <iconify-icon icon="heroicons:folder-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                  <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">Explorer</div>
                              </div>
                              <div title={t("settings-category-integrations", "Integrations")} 
                                      className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-integrations' ? 'select' : ''}`}
                                      onClick={() => scrollToSettings('settings-category-integrations')}
                                  >
                                  <iconify-icon icon="heroicons:puzzle-piece-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                  <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("settings-category-integrations", "Integrations")}</div>
                              </div>
                              <div title={t("page-debug", "Debug")} 
                                      className={`entry group flex items-center border-b py-2 px-3 transition-colors lg:gap-2 cursor-pointer ${activeSettingsSection === 'settings-category-debug' ? 'select' : ''}`}
                                      onClick={() => scrollToSettings('settings-category-debug')}
                                  >
                                  <iconify-icon icon="heroicons:bug-ant-20-solid" className="flex items-center justify-center text-xl transition-opacity group-hover:opacity-100 opacity-50 group-active:opacity-50"></iconify-icon>
                                  <div className="caption hidden transition-opacity group-hover:opacity-100 lg:flex opacity-50 group-active:opacity-50">{t("page-debug", "Debug")}</div>
                              </div>
    	                    </div>
                        <div className="flex max-h-full grow flex-col overflow-hidden min-h-0">
                          <div className="hw-textbox flex-shrink-0 rounded-md px-2 py-1">
                            <div className="inner flex items-center gap-2">
                              <iconify-icon icon="fluent:search-20-filled" className="flex items-center justify-center"></iconify-icon>
                              <input 
                                className="w-full border-none bg-transparent text-inherit outline-none" 
                                type="text" 
                                placeholder="Search settings..."
                                value={settingsSearch}
                                onChange={(e) => setSettingsSearch(e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="pages flex grow flex-col overflow-y-auto relative min-h-0" ref={settingsPagesRef} onScroll={handleSettingsScroll}>


                            {/* APPLICATION */}
                            <div id="appsettings" className="page">
                              <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                <iconify-icon icon="fluent:wrench-20-filled" className="flex items-center justify-center"></iconify-icon> {t("settings-appcategory", "Application")}
                              </div>

                              <SettingsRow
                                search={deferredSettingsSearch}
                                label={t("settings-reset", "Reset all settings")}
                                description={t("settings-reset-desc", "Pressing this button will reset all settings and close the application.")}
                                content={
                                  <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => {
                                    localStorage.removeItem('synapse_settings')
                                    localStorage.removeItem('synapse_tabs')
                                    localStorage.removeItem('selectedTheme')
                                    localStorage.removeItem('githubPAT')
                                    localStorage.removeItem('synapseai_key')
                                    window.location.reload()
                                  }}>{t("settings-reset-short", "Reset")}</button>
                                }
                              />

                              <SettingsRow
                                search={deferredSettingsSearch}
                                label={t("settings-view-changelog", "Show changelog")}
                                description={t("settings-view-changelog-desc", "Clicking this will show you the changelog for the latest version.")}
                                content={
                                  <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setShowChangelog(true)}>{t("button-show", "Show")}</button>
                                }
                              />
                                <SettingsRow
                                  search={deferredSettingsSearch}
                                  label={t("settings-experimental", "Experimental settings")}
                                  description={t("settings-experimental-desc", "Enable or disable access to experimental, potentially unstable settings.")}
                                >
                                  <CB value={experimentalSettings} onChange={setExperimentalSettings} />
                                </SettingsRow>
                            </div>

                            {/* EDITOR */}
                            <div id="settings-category-editor" className="page">
                              <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                <iconify-icon icon="fluent:code-20-filled" className="flex items-center justify-center"></iconify-icon>{t("page-editor", "Editor")}</div>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-actionbar-direction", "Action bar position")} description={t("settings-actionbar-direction-desc", "Adjust the vertical location of the actionbar.")}>
                                <OptBtn active={actionBarPos === 0} onClick={() => setActionBarPos(0)} icon="fluent:align-left-16-filled" label={t("settings-actionbar-opt1", "Align to left (Classic style)")} />
                                <OptBtn active={actionBarPos === 1} onClick={() => setActionBarPos(1)} icon="fluent:align-right-16-filled" label={t("settings-actionbar-opt2", "Align to right (Modern style)")} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-ai", "AI features")} description={t("settings-ai-desc", "Enable beta AI features for code editing.")}>
                                <CB value={aiFeatures} onChange={setAiFeatures} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-compactbtns", "Compact editor buttons")} description={t("settings-compactbtns-desc", "Reduces the size of the editor buttons.")}>
                                <CB value={compactButtons} onChange={setCompactButtons} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-squaretabs", "Compact tabs")} description={t("settings-squaretabs-desc", "Use compact square tabs instead of round padded ones.")}>
                                <CB value={compactTabs} onChange={setCompactTabs} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-contextualexecution", "Contextual execution")} description={t("settings-contextualexecution-desc", "Files ran from the UI will assume the workspace of their directory.")}>
                                <CB value={contextualExecution} onChange={setContextualExecution} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-newtabcontent", "Default Tab Content")} description={t("settings-newtabcontent-desc", "What will be written to the contents of a new tab.")}>
                                  <div id="newtabcontent" className="hw-textbox rounded-md px-2 py-1">
                                    <div className="inner flex items-center gap-2">
                                      <input className="w-full border-none bg-transparent text-inherit outline-none" type="" placeholder="print('Synapse winning!')" value={defaultTabContent ?? ''} onChange={e => setDefaultTabContent(e.target.value)} />
                                    </div>
                                  </div>
                                  <button disabled={defaultTabContent === defaultTabContentSaved} className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default ${defaultTabContent === defaultTabContentSaved ? 'pointer-events-none opacity-50' : ''}`} onClick={() => setDefaultTabContentSaved(defaultTabContent)}>
                                    <iconify-icon icon="fluent:save-20-filled" className="flex items-center justify-center"></iconify-icon> {t("button-save-file", "Save")}
                                  </button>
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-filelist", "Directories in sidebar")} description={t("settings-filelist-desc", "You can set extra directories to show up in the sidebar.")}>
                                  <div className="hw-list rounded-lg border min-w-[24rem]">
                                    <div className="caption flex items-center rounded-t-lg p-1 border-b">
                                      <div className="flex ml-auto gap-2">
                                        <div
                                          className="flex items-center justify-center text-lg active:opacity-50 cursor-pointer"
                                          onClick={() => {
                                            if (selectedDir) {
                                              setDirectories(prev => prev.filter(d => d !== selectedDir))
                                              setSelectedDir(null)
                                            }
                                          }}
                                        >
                                          <iconify-icon icon="fluent:subtract-20-filled" className="flex items-center justify-center"></iconify-icon>
                                        </div>
                                        <div
                                          className="flex items-center justify-center text-lg active:opacity-50 cursor-pointer"
                                          onClick={async () => {


                                            const path = await window.electron?.selectDirectory()

                                            if (path && !directories.includes(path)) {
                                              setDirectories(prev => [...prev, path])
                                              setSelectedDir(path)
                                            }
                                          }}
                                        >
                                          <iconify-icon icon="fluent:add-20-filled" className="flex items-center justify-center"></iconify-icon>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="divide-y rounded-b-lg">
                                      {directories.length === 0 ? (
                                        <div className="text-xs px-2 py-1 opacity-40 italic">{t("no-directories", "No directories added")}</div>
                                      ) : directories.map(dir => (
                                        <div
                                          key={dir}
                                          className={`value text-xs last:rounded-b-lg px-2 py-1 cursor-pointer ${selectedDir === dir ? 'selected' : ''}`}
                                          onClick={() => setSelectedDir(dir)}
                                        >
                                          {dir}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-informationarea", "Display information area")} description={t("settings-informationarea-desc", "Whether the information area below the editor should be shown.")}>
                                <CB value={displayInfoArea} onChange={setDisplayInfoArea} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-editorstyle", "Editor action bar position")} description={t("settings-editorstyle-desc", "Adjust the vertical position of the editor action bar and tabs.")}>
                                  <OptBtn active={editorStyle === 0} onClick={() => setEditorStyle(0)} icon="fluent:panel-bottom-contract-20-filled" label={t("actions-bottom-tabs-top", "Actions on bottom, tabs on top")} />
                                  <OptBtn active={editorStyle === 1} onClick={() => setEditorStyle(1)} icon="fluent:panel-top-contract-20-filled" label={t("actions-top-tabs-bottom", "Actions on top, tabs on bottom")} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-scrollspeed", "Editor scroll speed")} description={t("settings-scrollspeed-desc", "Adjusts the speed at which the mouse scrolls in the editor.")}>
                                  <SliderInput min={10} max={300} value={editorScrollSpeed} onChange={setEditorScrollSpeed} />
                              </SettingsRow>
                              {experimentalSettings && (
                                <div className="flex items-center pl-4 -mt-2">
                                  <div title="This is an experimental setting. Use at your own risk.">
                                    <svg xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="text-yellow-500 text-xl iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0zM12 15.75h.007v.008H12z"></path></svg>
                                  </div>
                                  <div className="w-full">
                                    <SettingsRow
                                      search={deferredSettingsSearch}
                                      label={t("settings-enable-sounds", "Enable sounds")}
                                      description={t("settings-enable-sounds-desc", "When enabled, certain interface elements and notifications will have subtle sounds.")}
                                    >
                                      <CB value={enableSounds} onChange={setEnableSounds} />
                                    </SettingsRow>
                                  </div>
                                </div>
                              )}


                              <SettingsRow search={deferredSettingsSearch} label={t("settings-fsize", "Font Size")} description={t("settings-fsize-desc", "Changes the size of the editor font.")}>
                                  <SliderInput min={8} max={48} value={fontSize} onChange={setFontSize} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-formatonsave", "Format on save")} description={t("settings-formatonsave-desc", "Automatically format your code when saving to a file.")}>
                                <CB value={formatOnSave} onChange={setFormatOnSave} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-hidefiles", "Hide sidebar")} description={t("settings-hidefiles-desc", "Toggle the visiblity of the sidebar. CTRL+B can also be used.")}>
                                <CB value={hideSidebar} onChange={setHideSidebar} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-ligatures", "Ligatures")} description={t("settings-ligatures-desc", "Enables whether font ligatures will be rendered.")}>
                                <CB value={ligatures} onChange={setLigatures} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-lualsp", "Lua language server")} description={t("settings-lualsp-desc", "Enables the intelligent autocompletion and intellisense engine. Requires restart to apply.")}>
                                <CB value={luaLSP} onChange={setLuaLSP} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-tokenizationlines", "Maximum characters to tokenize per line")} description={t("settings-tokenizationlines-desc", "Controls the number of characters that is styled per editor line.")}>
                                  <SliderInput min={420} max={50000} value={maxTokensPerLine} onChange={setMaxTokensPerLine} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-minimap", "Minimap")} description={t("settings-minimap-desc", "Configure the editor minimap.")}>
                                  <OptBtn active={minimap === 0} onClick={() => setMinimap(0)} icon="fluent:presence-blocked-16-regular" label={t("minimap-no", "No minimap")} />
                                  <OptBtn active={minimap === 1} onClick={() => setMinimap(1)} icon="fluent:panel-right-contract-16-filled" label={t("minimap-right", "Minimap on right")} />
                                  <OptBtn active={minimap === 2} onClick={() => setMinimap(2)} icon="fluent:panel-left-contract-16-filled" label={t("minimap-left", "Minimap on left")} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-unsavedwarn", "Show unsaved warnings")} description={t("settings-unsavedwarn-desc", "Warnings will be shown when trying to delete unsaved content.")}>
                                <CB value={showUnsavedWarnings} onChange={setShowUnsavedWarnings} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-sidebarlayout", "Sidebar position")} description={t("settings-sidebarlayout-desc", "Adjust the horizontal location of the sidebar (file list).")}>
                                  <OptBtn active={sidebarPos === 0} onClick={() => setSidebarPos(0)} icon="fluent:align-left-16-filled" label={t("align-left", "Align to left")} />
                                  <OptBtn active={sidebarPos === 1} onClick={() => setSidebarPos(1)} icon="fluent:align-right-16-filled" label={t("align-right", "Align to right")} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-animcursor", "Smooth Cursor")} description={t("settings-animcursor-desc", "Enables smooth movement of the cursor.")}>
                                <CB value={smoothCursor} onChange={setSmoothCursor} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-smoothscroll", "Smooth Movement")} description={t("settings-smoothscroll-desc", "Enables smooth scrolling in the editor.")}>
                                <CB value={smoothMovement} onChange={setSmoothMovement} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-stickyscroll", "Sticky scroll")} description={t("settings-stickyscroll-desc", "Shows which scope you are in at the top of the editor.")}>
                                <CB value={stickyScroll} onChange={setStickyScroll} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-tablength", "Tab Length")} description={t("settings-tablength-desc", "Changes the amount of tabs inserted for indentation.")}>
                                  <SliderInput min={2} max={8} value={tabLength} onChange={setTabLength} />
                              </SettingsRow>

                              <SettingsRow search={deferredSettingsSearch} label={t("settings-wordwrap", "Word wrap")} description={t("settings-wordwrap-desc", "Wraps off-screen lines when enabled.")}>
                                <CB value={wordWrap} onChange={setWordWrap} />
                              </SettingsRow>
                            </div>

                            {/* CONSOLE */}
                            <div id="settings-category-console" className="page">
                              <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                <iconify-icon icon="fluent:window-console-20-filled" className="flex items-center justify-center"></iconify-icon> {t("settings-category-console", "Console")}
                              </div>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-lspconsole", "Log language server errors to output")} description={t("settings-lspconsole-desc", "Mostly for UI developers that are toying with the LSP.")}>
                                <CB value={logLSPErrors} onChange={setLogLSPErrors} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-preservationcount", "Maximum log count for preservation")} description={t("settings-preservationcount-desc", "Maximum amount of console messages to be preserved. Default: 720")}>
                                  <SliderInput min={64} max={8192} value={maxLogCount} onChange={setMaxLogCount} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-preservelogs", "Preserve logs across launches")} description={t("settings-preservelogs-desc", "If enabled, console logs will be preserved and loaded every launch. Could take space very rapidly.")}>
                                <CB value={preserveLogs} onChange={setPreserveLogs} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-autoconsole", "Show console at launch")} description={t("settings-autoconsole-desc", "Whether the console will show up under the editor at launch.")}>
                                <CB value={showConsoleAtLaunch} onChange={setShowConsoleAtLaunch} />
                              </SettingsRow>
                            </div>

                            {/* LAYOUT */}
                            <div id="settings-category-interface" className="page">
                              <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                <iconify-icon icon="fluent:layer-diagonal-20-filled" className="flex items-center justify-center"></iconify-icon> {t("settings-category-interface", "Layout")}
                              </div>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-topmost", "Always on top")} description={t("settings-topmost-desc", "Forces the interface to render on top of all windows.")}>
                                <CB value={alwaysOnTop} onChange={setAlwaysOnTop} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-classiclayout", "Classic layout mode")} description={t("settings-classiclayout-desc", "Emulates the classic editor layout from yesteryear.")}>
                                <CB value={classicLayout} onChange={setClassicLayout} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-verticalnavcenter", "Dealign vertical navbar items")} description={t("settings-verticalnavcenter-desc", "Moves the vertical navbar items to the top instead of the center.")}>
                                <CB value={dealignNavbar} onChange={setDealignNavbar} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-forgetdisconnections", "Forget instances on disconnect")} description={t("settings-forgetdisconnections-desc", "Forget an instance upon disconnect even if a tab has it selected.")}>
                                <CB value={forgetOnDisconnect} onChange={setForgetOnDisconnect} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-scale", "Interface Scale")} description={t("settings-scale-desc", "Sets the zoom level of the UI.")}>
                                  <SliderInput min={25} max={150} value={interfaceScale} onChange={setInterfaceScale} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-logconsole", "Log console to file (console.log)")} description={t("settings-logconsole-desc", "Save all console outputs to console.log")}>
                                <CB value={logToFile} onChange={setLogToFile} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-navbarstyle", "Navigation bar layout")} description={t("settings-navbarstyle-desc", "Adjust the layout and positioning of the navigation bar.")}>
                                  <OptBtn active={navbarStyle === 0} onClick={() => setNavbarStyle(0)} icon="fluent:panel-top-contract-20-filled" label={t("align-top", "Align to top")} />
                                  <OptBtn active={navbarStyle === 1} onClick={() => setNavbarStyle(1)} icon="fluent:panel-left-contract-20-filled" label={t("align-left", "Align to left")} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-silentlaunch", "Silent launch")} description={t("settings-silentlaunch-desc", "Drastically reduces the presence of the interface")}>
                                <CB value={silentLaunch} onChange={setSilentLaunch} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-windowtransparency", "Transparent window")} description={t("settings-windowtransparency-desc", "Use a different rendering mode for theme transparency effects. Applies on reboot.")}>
                                <CB value={transparentWindow} onChange={setTransparentWindow} />
                              </SettingsRow>
                              
                              <SettingsRow search={deferredSettingsSearch} label={t("settings-tray", "Use tray icon")} description={t("settings-tray-desc", "Enables the tray icon and hides the window when minimizing.")}>
                                <CB value={useTrayIcon} onChange={setUseTrayIcon} />
                              </SettingsRow>
                            </div>

                            {/* EXPLORER */}
                              <div id="settings-category-explorer" className="page">
                                <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                  <iconify-icon icon="heroicons:folder-solid" className="flex items-center justify-center"></iconify-icon> Explorer
                                </div>
                                <SettingsRow search={deferredSettingsSearch} label={t("settings-dmsync", "DataModel synchronization")} description={t("settings-dmsync-desc", "Automatically adds instance contents into intellisense.")}>
                                  <CB value={dataModelSync} onChange={setDataModelSync} />
                                </SettingsRow>
                              </div>

                              {/* INTEGRATIONS */}
                              <div id="settings-category-integrations" className="page">
                                <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                  <iconify-icon icon="heroicons:puzzle-piece-solid" className="flex items-center justify-center"></iconify-icon> Integrations
                                </div>
                                <SettingsRow search={deferredSettingsSearch} label={t("settings-gistpat", "Gist Personal Access Token")} description={t("settings-gistpat-desc", "GitHub PAT for Gist integration.")}>
                                  <button onClick={() => setShowGithubDialog(true)} className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none cursor-default">Integrate</button>
                                </SettingsRow>
                              </div>

                              {/* DEBUG */}
                              <div id="settings-category-debug" className="page">
                                <div className="category-label sticky top-0 z-10 flex items-center gap-1 p-1 lg:gap-2 lg:p-2">
                                  <iconify-icon icon="heroicons:bug-ant-20-solid" className="flex items-center justify-center"></iconify-icon>{t("page-debug", "Debug")}</div>
                                <SettingsRow search={deferredSettingsSearch} label={t("settings-debugmode", "Debug mode")} description="Enable or disable debug mode features.">
                                  <div className="flex gap-4 ml-auto">
                                    <CB value={debugMode} onChange={setDebugMode} />
                                  </div>
                                </SettingsRow>
                                
                              </div>
                              <div style={{ height: '7vh', flexShrink: 0 }}></div>

                        </div>
    	                </div>
    	            </div>
    	        </div>
    	</div>    

      {unsavedWarningTab !== null && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:warning-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">{t("warning-erase-title", "Erase unsaved content")}</div>
                {t("warning-erase-text", "Are you sure you want to do this? All unsaved code will be erased!")}
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => forceCloseTab(unsavedWarningTab)}>{t("dialog-yes", "Yes")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setUnsavedWarningTab(null)}>{t("dialog-no", "No")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {contextMenu && (
        <>
          <div className="inset-0 z-40" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }} onClick={() => setContextMenu(null)} />
          <div className="hw-contextmenu pointer-events-auto z-50 flex flex-col rounded-md" style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x }}>
            {!contextMenu.isDir && (
              <>
                <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                  executePath(contextMenu.path)
                  setContextMenu(null)
                }}>
                  <iconify-icon icon="fluent:play-20-regular" className="flex items-center justify-center"></iconify-icon> {t("contextmenu-execute", "Execute")}
                </div>
                <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                  openFileInTab(contextMenu.path)
                  setContextMenu(null)
                }}>
                  <iconify-icon icon="fluent:document-arrow-up-20-filled" className="flex items-center justify-center"></iconify-icon> {t("button-open-file", "Open")}
                </div>
              </>
            )}
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              if (window.confirm('Delete this file?')) {
                window.electron.deleteFile(contextMenu.path)
              }
              setContextMenu(null)
            }}>
              <iconify-icon icon="fluent:delete-20-filled" className="flex items-center justify-center"></iconify-icon> {t("sidebar-gists-delete", "Delete")}
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              window.electron.showItemInFolder(contextMenu.path)
              setContextMenu(null)
            }}>
              <iconify-icon icon="fluent:folder-20-filled" className="flex items-center justify-center"></iconify-icon> Open in folder
            </div>
            {!contextMenu.isDir && (
              <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                const parentDir = contextMenu.path.replace(/[\\/][^\\/]+$/, '')
                if (parentDir && !directories.includes(parentDir)) {
                  setDirectories(prev => [...prev, parentDir])
                }
                setContextMenu(null)
              }}>
                <iconify-icon icon="fluent:folder-add-20-filled" className="flex items-center justify-center"></iconify-icon> Open in Workspace
              </div>
            )}
            {contextMenu.isDir && (
              <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                setAccentDialogDetails({ path: contextMenu.path })
                setContextMenu(null)
              }}>
                <iconify-icon icon="fluent:color-20-filled" className="flex items-center justify-center"></iconify-icon> Set accent
              </div>
            )}
          </div>
        </>
      )}

      {targetContextMenu && (
        <>
          <div className="inset-0 z-40" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }} onClick={() => setTargetContextMenu(null)} />
          <div className="hw-contextmenu pointer-events-auto z-50 flex flex-col rounded-md" style={{ position: 'fixed', top: targetContextMenu.y, left: targetContextMenu.x }}>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              msExecuteScript('setclipboard(tostring(game.JobId))')
              setTargetContextMenu(null)
            }}>
              <iconify-icon icon="fluent:clipboard-20-filled" className="flex items-center justify-center"></iconify-icon> Copy Job ID
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              msExecuteScript('setclipboard(tostring(game.PlaceId))')
              setTargetContextMenu(null)
            }}>
              <iconify-icon icon="fluent:clipboard-20-filled" className="flex items-center justify-center"></iconify-icon> Copy Place ID
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              msExecuteScript('setclipboard(tostring(game.GameId))')
              setTargetContextMenu(null)
            }}>
              <iconify-icon icon="fluent:clipboard-20-filled" className="flex items-center justify-center"></iconify-icon> Copy Game ID
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              msExecuteScript('setclipboard("roblox://experiences/start?placeId=" .. game.PlaceId .. "&gameInstanceId=" .. game.JobId)')
              setTargetContextMenu(null)
            }}>
              <iconify-icon icon="fluent:link-20-filled" className="flex items-center justify-center"></iconify-icon> Copy Join String
            </div>
          </div>
        </>
      )}

      {accentDialogDetails && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 z-50" style={{ position: 'fixed', inset: 0 }}>
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:color-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">Set accent</div>
                <div className="flex gap-1">
                  {[
                    'white', 'rgb(239, 68, 68)', 'rgb(249, 115, 22)', 'rgb(245, 158, 11)', 'rgb(234, 179, 8)',
                    'rgb(132, 204, 22)', 'rgb(34, 197, 94)', 'rgb(16, 185, 129)', 'rgb(20, 184, 166)',
                    'rgb(6, 182, 212)', 'rgb(14, 165, 233)', 'rgb(59, 130, 246)', 'rgb(99, 102, 241)',
                    'rgb(139, 92, 246)', 'rgb(168, 85, 247)', 'rgb(217, 70, 239)', 'rgb(236, 72, 153)', 'rgb(244, 63, 94)'
                  ].map(color => (
                    <div
                      key={color}
                      className="rounded-full p-2 hover:brightness-150 active:opacity-50"
                      style={{ backgroundColor: color }}
                      onClick={() => {
                        setFolderColors(prev => ({ ...prev, [accentDialogDetails.path]: color }))
                        setAccentDialogDetails(null)
                      }}
                    ></div>
                  ))}
                </div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setAccentDialogDetails(null)}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {loginErrorMenu && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50">
          <div
            className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border"
            style={{ animationName: 'elem-blur-in', animationDuration: '100ms', animationFillMode: 'forwards' }}
          >
            <div className="flex grow gap-4 p-4">
              <iconify-icon
                icon="heroicons:user"
                className="flex items-center justify-center translate-y-1 text-2xl"
                style={{ color: 'white' }}
              ></iconify-icon>

              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">Login problem</div>
                Failed to log into your account. User cancelled the authorization. Do you want to try again?
              </div>
            </div>

            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default">
                  {t("dialog-yes", "Yes")}
                </button>

                <button
                  className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                  onClick={() => window.close()}
                >
                  {t("dialog-no", "No")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tabContextMenu && (
        <>
          <div className="inset-0 z-40" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }} onClick={() => setTabContextMenu(null)} />
          <div className="hw-contextmenu pointer-events-auto z-50 flex flex-col rounded-md" style={{ position: 'fixed', top: tabContextMenu.y, left: tabContextMenu.x }}>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              const tabId = tabContextMenu.tabId
              const sourceTab = tabsRef.current.find(t => t.id === tabId)

              if (sourceTab) {

                const model = modelsRef.current[tabId]
                const content = model && !model.isDisposed() ? model.getValue() : (sourceTab.content || '')

                const newId = nextTabIdRef.current++
                setTabs(prev => [...prev, {
                  id: newId,
                  title: 'Copy of ' + sourceTab.title,
                  content: content
                }])
                setActiveTab(newId)
              }
              setTabContextMenu(null) 
            }}>
              <iconify-icon icon="fluent:clipboard-20-filled" className="flex items-center justify-center"></iconify-icon> {t("tab-duplicate", "Duplicate")}
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              executeTab(tabContextMenu.tabId)
              setTabContextMenu(null)
            }}>
              <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center"></iconify-icon> {t("contextmenu-execute", "Execute")}
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              const editor = editorsRef.current[tabContextMenu.tabId]
              editor?.getAction('editor.action.formatDocument')?.run()
              setTabContextMenu(null)
            }}>
              <iconify-icon icon="fluent:math-format-linear-24-filled" className="flex items-center justify-center"></iconify-icon> Format
            </div>
            <div style={{ position: 'relative' }} onMouseEnter={() => { setCustomizeOpen(true); setSetIconOpen(false) }} onMouseLeave={() => { setCustomizeOpen(false); setSetIconOpen(false) }}>
              <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer">
                <iconify-icon icon="fluent:edit-20-filled" className="flex items-center justify-center"></iconify-icon> Customize
                <iconify-icon icon="fluent:chevron-right-20-regular" className="flex items-center justify-center ml-auto"></iconify-icon>
              </div>
              {customizeOpen && (
                <div style={{ position: 'absolute', top: 0, left: '100%' }}>
                  <div className="hw-contextmenu pointer-events-auto flex flex-col rounded-md">
                    <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                      setRenameTabId(tabContextMenu.tabId)
                      setRenameInitialValue(tabsRef.current.find(t => t.id === tabContextMenu.tabId)?.title ?? '')
                      setShowRenameTab(true)
                      setTabContextMenu(null)
                    }}>
                      <iconify-icon icon="fluent:rename-24-filled" className="flex items-center justify-center"></iconify-icon> {t("tab-rename", "Rename")}
                    </div>
                    <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                      setPinnedTabs(prev => {
                        const next = new Set(prev)
                        if (next.has(tabContextMenu.tabId)) next.delete(tabContextMenu.tabId)
                        else next.add(tabContextMenu.tabId)
                        return next
                      })
                      setTabContextMenu(null)
                    }}>
                      <iconify-icon icon="fluent:pin-12-filled" className="flex items-center justify-center"></iconify-icon> Toggle pin
                    </div>
                    <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => setTabContextMenu(null)}>
                      <iconify-icon icon="fluent:lock-20-filled" className="flex items-center justify-center"></iconify-icon> Toggle readonly
                    </div>
                    <div style={{ position: 'relative' }} onMouseEnter={() => setSetIconOpen(true)} onMouseLeave={() => setSetIconOpen(false)}>
                      <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer">
                        <iconify-icon icon="fluent:icons-24-filled" className="flex items-center justify-center"></iconify-icon> Set icon
                        <iconify-icon icon="fluent:chevron-right-20-regular" className="flex items-center justify-center ml-auto"></iconify-icon>
                      </div>
                      {setIconOpen && (
                        <div style={{ position: 'absolute', top: 0, left: '100%' }}>
                          <div className="hw-contextmenu pointer-events-auto flex flex-col rounded-md">
                            {[
                              { icon: 'fluent:border-none-24-filled', label: 'None', value: null },
                              { icon: 'fluent:star-24-filled', label: 'Star' },
                              { icon: 'fluent:lightbulb-24-filled', label: 'Lightbulb' },
                              { icon: 'fluent:flash-24-filled', label: 'Turbo' },
                              { icon: 'fluent:window-console-20-filled', label: 'Commands' },
                              { icon: 'fluent:beaker-24-filled', label: 'Beaker' },
                              { icon: 'fluent:shield-24-filled', label: 'Shield' },
                              { icon: 'fluent:chess-20-filled', label: 'Chess' },
                              { icon: 'ri:sword-fill', label: 'Swords' },
                              { icon: 'fluent:animal-rabbit-24-filled', label: 'Rabbit' },
                            ].map(({ icon, label, value }) => (
                              <div key={label} className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
                                setTabIcons(prev => ({ ...prev, [tabContextMenu.tabId]: value !== undefined ? value : icon }))
                                setTabContextMenu(null)
                              }}>
                                <iconify-icon icon={icon} className="flex items-center justify-center"></iconify-icon> {label}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => setTabContextMenu(null)}>
              <iconify-icon icon="fluent:folder-link-20-filled" className="flex items-center justify-center"></iconify-icon> Set directory
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => setTabContextMenu(null)}>
              <iconify-icon icon="fluent:flash-20-filled" className="flex items-center justify-center"></iconify-icon> {t("tab-reset-targets", "Reset targets")}
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              setAutoExecuteTabs(prev => {
                const next = new Set(prev)
                if (next.has(tabContextMenu.tabId)) next.delete(tabContextMenu.tabId)
                else next.add(tabContextMenu.tabId)
                return next
              })
              setTabContextMenu(null)
            }}>
              <iconify-icon icon="fluent:settings-20-filled" className="flex items-center justify-center"></iconify-icon> Toggle auto-execute
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => { setTabs(prev => prev.filter(t => t.id === tabContextMenu.tabId)); setActiveTab(tabContextMenu.tabId); setTabContextMenu(null) }}>
              <iconify-icon icon="fluent:dismiss-20-filled" className="flex items-center justify-center"></iconify-icon> Close all but this
            </div>
            <div className="entry relative flex items-center gap-2 py-1 px-2 min-w-[10rem] whitespace-nowrap cursor-pointer" onClick={() => {
              const tabId = tabContextMenu.tabId
              const tab = tabs.find(t => t.id === tabId)
              const model = modelsRef.current[tabId]
              const content = model && !model.isDisposed() ? model.getValue() : (tab?.content || '')
              window.electron?.editorOpen?.({ tabId, content, title: tab?.title || 'Untitled' })
              setTabContextMenu(null)
            }}>
              <svg xmlns="http://www.w3.org/2000/svg" width="1.4em" height="1.4em" viewBox="-5 -5 24 24" style={{flexShrink:0}}><path d="M-5 -5h24v24H-5z" fill="none" /><path fill="currentColor" d="M8 3.414v5.642a1 1 0 1 1-2 0V3.414L4.879 4.536A1 1 0 0 1 3.464 3.12L6.293.293a.997.997 0 0 1 1.414 0l2.829 2.828A1 1 0 1 1 9.12 4.536zM3 6a1 1 0 1 1 0 2H2v4h10V8h-1a1 1 0 0 1 0-2h1a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" /></svg> Undock
            </div>
          </div>
        </>
      )}

      {showPluginWarning && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:warning-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'orange' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">May be unsafe!</div>
                <p>Enabling plugins <b>can be unsafe</b> as they involve running arbitrary code. <b>Only enable this if you have trusted plugins and you know what you're doing!</b></p>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => { setEnablePlugins(true); setShowPluginWarning(false); }}>{t("dialog-ok", "Ok")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setShowPluginWarning(false)}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showThemeOverride && pendingThemeSettings && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] max-w-md flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:warning-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'orange' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">Theme Settings Override</div>
                <p className="text-sm">The theme <b>{pendingThemeSettings.name || selectedTheme}</b> has special setting overrides:</p>
                <div className="text-xs opacity-70 bg-black/30 rounded p-2 max-h-32 overflow-y-auto">
                  {Object.entries(pendingThemeSettings.settingOverrides || {}).map(([key, value]) => (
                    <div key={key} className="py-0.5">
                      • <span className="font-mono">{key}</span>: <span className="text-blue-400">{String(value)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs opacity-60 mt-2">{t("ui-restart-required", "Applying these settings may require restarting Synapse for full effect.")}</p>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button 
                  className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                  onClick={() => {
                    
                    const overrides = pendingThemeSettings.settingOverrides || {}
                    
                    
                    if (overrides.squaretabs !== undefined) setCompactTabs(overrides.squaretabs)
                    if (overrides['actionbar-direction'] !== undefined) setActionBarPos(overrides['actionbar-direction'])
                    if (overrides.classiclayout !== undefined) setClassicLayout(overrides.classiclayout)
                    if (overrides.navbarstyle !== undefined) setNavbarStyle(overrides.navbarstyle)
                    
                    setShowThemeOverride(false)
                    setPendingThemeSettings(null)
                  }}
                >
                  Apply Settings
                </button>
                <button 
                  className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                  onClick={() => {
                    setShowThemeOverride(false)
                    setPendingThemeSettings(null)
                  }}
                >
                  Skip
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAddBookmark && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:bookmark-add-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">{t("ui-add-bookmark", "Add bookmark")}</div>
                Insert your bookmark's URI below.
              </div>
            </div>
            <div className="mx-2 mb-2">
              <div className="hw-textbox rounded-md px-2 py-1">
                <div className="inner flex items-center gap-2">
                  <input
                    className="w-full border-none bg-transparent text-inherit outline-none"
                    type=""
                    ref={bookmarkInputRef}
                    defaultValue=""
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => {
                  const val = bookmarkInputRef.current?.value?.trim()
                  if (bookmarkInputRef.current) bookmarkInputRef.current.value = ''
                  setShowAddBookmark(false)
                  if (!val) return
                  if (val.startsWith('synx://add-bookmark/')) {
                    try {
                      const payload = val.replace(/^synx:\/\/add-bookmark\//, '')
                      const data = JSON.parse(decodeURIComponent(escape(atob(payload))))
                      setPendingBookmark(data)
                    } catch {}
                  } else {
                    let name = val
                    try { name = decodeURIComponent(val.split('/').filter(Boolean).pop() || val) } catch {}
                    setPendingBookmark({ name, uri: val })
                  }
                }}>{t("dialog-ok", "Ok")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => { if (bookmarkInputRef.current) bookmarkInputRef.current.value = ''; setShowAddBookmark(false) }}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showGithubDialog && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:cloud-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">GitHub</div>
                You need to provide a GitHub PAT. Do you want to create a new personal authentication token? You will need to grant it Read and write access to Gists.
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => { window.open('https://github.com/settings/personal-access-tokens/new', '_blank'); setShowGithubDialog(false); setShowGithubPAT(true) }}>{t("dialog-yes", "Yes")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => { setShowGithubDialog(false); setShowGithubPAT(true) }}>{t("dialog-no", "No")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showGithubPAT && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:cloud-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">GitHub PAT</div>
                Please input your personal authentication token below.
              </div>
            </div>
            <div className="mx-2 mb-2">
              <div className="hw-textbox rounded-md px-2 py-1">
                <div className="inner flex items-center gap-2">
                  <input
                    className="w-full border-none bg-transparent text-inherit outline-none"
                    type="password"
                    ref={githubPATInputRef}
                    defaultValue=""
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => {
                  const token = (githubPATInputRef.current?.value ?? '').trim()
                  if (token) { localStorage.setItem('githubPAT', token); setGithubPAT(token); fetchGists(token) }
                  if (githubPATInputRef.current) githubPATInputRef.current.value = ''; setShowGithubPAT(false)
                }}>{t("dialog-ok", "Ok")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => { if (githubPATInputRef.current) githubPATInputRef.current.value = ''; setShowGithubPAT(false) }}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}



      {showChangelog && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[36rem] max-w-2xl w-full flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in', maxHeight: '80vh' }}>
            <div className="flex items-center gap-2 border-b px-4 py-3 flex-shrink-0">
              <iconify-icon icon="fluent:history-20-filled" className="flex items-center justify-center text-xl"></iconify-icon>
              <div className="font-bold text-lg">{t("ui-changelog", "Changelog")}</div>
              <div className="flex gap-1 ml-4">
                <button className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-0.5 text-xs cursor-default ${changelogTab === 'changelog' ? 'outline outline-1' : 'opacity-60'}`} onClick={() => setChangelogTab('changelog')}>
                  Updates
                </button>
                <button className={`hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-0.5 text-xs cursor-default ${changelogTab === 'history' ? 'outline outline-1' : 'opacity-60'}`} onClick={() => setChangelogTab('history')}>
                  History
                </button>
              </div>
              <button className="ml-auto opacity-50 hover:opacity-100 cursor-pointer" onClick={() => setShowChangelog(false)}>
                <iconify-icon icon="fluent:dismiss-20-filled" className="flex items-center justify-center"></iconify-icon>
              </button>
            </div>
            {changelogTab === 'changelog' && (
              <div className="flex flex-col gap-3 p-4 overflow-y-auto text-sm">
                <div className="flex flex-col gap-1">
                  <div className="font-semibold opacity-80">Synapse V3 — Latest</div>
                  <ul className="list-disc pl-4 opacity-60 flex flex-col gap-1">
                    <li>MacSploit TCP injection with PID display</li>
                    <li>SynapseAI powered by Groq streaming</li>
                    <li>Task/progress panel for injection status</li>
                    <li>Settings persistence across sessions</li>
                    <li>Auto-attach and forget-on-disconnect</li>
                    <li>Console panel toggle</li>
                    <li>Gateway loading animation</li>
                    <li>Target right-click: copy Job ID, Place ID, Game ID, join string</li>
                    <li>File context menu: Open in Workspace</li>
                    <li>Ctrl+Shift+O / Ctrl+Shift+R editor shortcuts</li>
                  </ul>
                </div>
              </div>
            )}
            {changelogTab === 'history' && (
              <div className="flex flex-col gap-4 p-4 overflow-y-auto text-sm leading-relaxed">
                <div className="opacity-40 text-xs">By Louka Ménard Blondin — August 28, 2024</div>
                <div className="font-bold text-xl">The Final Hours of Synapse X</div>
                <p className="opacity-80">You might be thinking, Louka, we haven't heard from you in a long time! I understand, and if you want reasons, I have many. The main one is that I have been very busy with work and going through some difficult times. However, I have finally had some time to reflect on these past two very tumultuous years.</p>
                <p className="opacity-80">This post talks about the period immediately preceding Synapse X's discontinuation and talks about my perspective of things as they unfolded. Most of this information was already discussed publicly in some shape or form, but it wasn't collected in one central spot.</p>

                <div className="font-bold text-base mt-2">What was Synapse 3.0 all about?</div>
                <p className="opacity-80">Synapse X 3.0, originally titled Synapse X 2020, was a completely new exploit that we decided to build from the ground up after a version of the Synapse X source code was released to the public in October 2019. It was supposed to be the successor to Synapse X and fix most of its technological debt accumulated over the years.</p>
                <p className="opacity-80">The main reason it took so long boils down to our desire to have a completely autonomous updating experience, where the exploit could essentially update itself without relying on too many hardcoded values. By the time we discontinued Synapse X, only half of our desired automation was done.</p>

                <div className="font-bold text-base mt-2">Interface</div>
                <p className="opacity-80">The interface was a big reason why it was taking forever. We sought to develop not only an interface on par with the competition but exceeding all possible expectations. Features implemented prior to discontinuation included:</p>
                <ul className="list-disc pl-5 opacity-70 flex flex-col gap-1">
                  <li>A theming engine based on customizable stylesheets with Acrylic/Mica material support on Electron</li>
                  <li>An auto-completion engine sourcing the DataModel structure for editor suggestions</li>
                  <li>A universal settings engine for cloud-synchronized script-specific settings (never shipped)</li>
                  <li>Syp — a package manager/script catalog with V3rmillion integration (got quite far)</li>
                  <li>A remote control interface scripts could program, accessible from phone or another computer</li>
                  <li>A plugin engine binding JavaScript functions to the Lua environment (prototype only)</li>
                  <li>A performant, searchable console window with many iterations</li>
                  <li>Built-in documentation, highly requested</li>
                  <li>A color-coded tab system with instance selection</li>
                </ul>

                <div className="font-bold text-base mt-2">Synapse Silicon</div>
                <p className="opacity-80">A radical idea that was eventually shelved was Synapse Silicon — our answer to free exploits. Silicon's purpose was to offer a free execution engine to script developers that they could distribute alongside their scripts. The compiler wouldn't be included in the distribution, preventing downstream executors. It was offered in two tiers: a free tier with ads while loading, and a pay-as-you-go tier. Silicon was shelved because it required a completely parallel development effort our team couldn't sustain.</p>

                <div className="font-bold text-base mt-2">Subscriptions</div>
                <p className="opacity-80">Synapse X 3.0 was meant to be a subscription-based product. Financial projections determined that the cost of infrastructure would eventually outgrow our revenue. We thought we would never hit this ceiling, but we eventually did. The announcement was controversial and we prepared accordingly — but we didn't expect people to try to actually harm us because of it.</p>
                <p className="opacity-80">We really messed up in the beginning because we didn't align on which terms to use. Even though "3.0" made it seem like an update, it was fundamentally a completely new product. We considered renaming it to Synapse XL but ultimately forwent the name change.</p>

                <div className="font-bold text-base mt-2">Website</div>
                <p className="opacity-80">The new Synapse X 3.0 website was beautiful — not just the homepage, but also a support system complete with its own ticketing system, live-updating moderation panel, detailed logs, and a complete remake of Nolt for feedback. We implemented single sign-on allowing the client to authenticate using the website as a login mechanism.</p>

                <div className="font-bold text-base mt-2">What was the V3rmillion disappearance all about?</div>
                <p className="opacity-80">The V3rmillion administration was looking to sell the website for a year or two before the sale was completed. Synapse was the first contacted. The decision, taken in ten minutes but delivered 14 days later, was a resounding no. We felt that having the website run by a competing exploit, while staying complacent to their ownership, was more advantageous than running it ourselves and seeing competitors depart for their own community. V3rmillion today is dead. A zombie. Most of the good people moved on to greener pastures.</p>

                <div className="font-bold text-base mt-2">What is the Roblox partnership all about?</div>
                <p className="opacity-80">Bitdancer summarizes it best: Roblox came to respect our skills, and we came to understand their vision. In the times preceding discontinuation, I felt the company suffered massive cognitive dissonance. We were all equally disappointed that after all this time, we were still working on a Roblox exploit. Over time, we came to identify more and more with the people fighting against exploits.</p>
                <p className="opacity-80">Synapse X was impacted by a series of vulnerabilities in the year immediately preceding its discontinuation. These were developed by mostly the same team of competing exploiters, which caused us to position ourselves differently. We realized we were no longer "just another exploit" — we became something wholly different to the competition. We could no longer reconcile ourselves with the community. Then someone at Roblox read a blog post I wrote about our cognitive dissonance, and they saw that we too opposed exploits in our very special way.</p>

                <div className="font-bold text-base mt-2">The broader state of things</div>
                <p className="opacity-80">If you're an exploiter reading this, I really recommend you stop exploiting. Not just because exploiting is bad, but because it's no longer what it used to be. The golden age of exploiting, between 2013 and 2016, is gone. All the new exploits are garbage. Their developers have no understanding of Windows internals and only possess a shallow understanding of reverse engineering.</p>
                <p className="opacity-80">Synapse continues to exist. We are working side-by-side with Roblox to improve their security and mitigate exploiting. It's work we love very much and have great familiarity in.</p>

                <div className="font-bold text-base mt-2">Personal notes</div>
                <p className="opacity-80">I am no longer the person I was on V3rmillion. Most people remember me as an asshole and yes, I definitely was one. With a community knee deep in toxicity, one of the most efficient ways to cope was to be an incredible cynic. I still retain some traces of assholeness here and there but I try to vacate it as much as I can.</p>
                <p className="opacity-80">I really miss a lot of the people I met on V3rmillion. I had a lot of great friends, and I wonder where they are now. I also want to shout-out Latte Softworks and its figurehead Reggie for hosting the last bastion of intelligence and sanity in the exploiting community.</p>

                <div className="font-bold text-base mt-2">Conclusion</div>
                <p className="opacity-80">One last thing: Synapse stood on the shoulders of giants. It was ProtoSmasher that came up with the perfect recipe for an exploit, itself building upon Elysian's own innovations. Without ProtoSmasher's contributions, Synapse wouldn't have went anywhere. Chirality's Seven introduced a new way of looking at script execution, but ProtoSmasher introduced the environment that made execution powerful.</p>
                <p className="opacity-80">I truly believe that we massively improved upon ProtoSmasher's ideas. We eventually doubled the power that an exploit could have. But ultimately, it was ProtoSmasher that revolutionized exploiting and created the potential for the growth of this community, no matter how bad it got in the end.</p>
                <p className="opacity-60 text-xs mt-4">— Louka Ménard Blondin, August 28, 2024 · Originally published at louka.mbf.gg</p>
              </div>
            )}
            <div className="flex h-14 w-full rounded-b-lg border-t items-center px-4 flex-shrink-0">
              <div className="ml-auto">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setShowChangelog(false)}>{t("dialog-close", "Close")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAiError && (
  <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
    <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
      <div className="flex grow gap-4 p-4">
        <iconify-icon icon="fluent:bot-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'red' }}></iconify-icon>
        <div className="flex h-full flex-col gap-2">
          <div className="caption align-top text-xl font-bold">{t("ai-error", "SynapseAI Error")}</div>
          SynapseAI has errored. Make sure your key is correct, has not expired, or that you have a valid Groq account at console.groq.com.
        </div>
      </div>
      <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
        <div className="ml-auto flex gap-2">
          <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setShowAiError(false)}>{t("dialog-ok", "Ok")}</button>
        </div>
      </div>
    </div>
  </div>
      )}

      {showRenameTab && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:edit-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">Rename tab</div>
                Input the new tab name below.
              </div>
            </div>
            <div className="mx-2 mb-2">
              <div className="hw-textbox rounded-md px-2 py-1">
                <div className="inner flex items-center gap-2">
                  <input
                    className="w-full border-none bg-transparent text-inherit outline-none"
                    type="text"
                    ref={renameInputRef}
                    defaultValue={renameInitialValue}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        const val = renameInputRef.current?.value?.trim()
                        if (val) setTabs(prev => prev.map(t => t.id === renameTabId ? { ...t, title: val } : t))
                        setShowRenameTab(false)
                      }
                    }}
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => {
                  const val = renameInputRef.current?.value?.trim()
                  if (val) setTabs(prev => prev.map(t => t.id === renameTabId ? { ...t, title: val } : t))
                  setShowRenameTab(false)
                }}>{t("dialog-ok", "Ok")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default" onClick={() => setShowRenameTab(false)}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSynapseKeyDialog && (
        <div className="flex h-full w-full select-none items-center justify-center transition-colors pointer-events-auto bg-black/50 absolute top-0 left-0 z-50">
          <div className="hw-dialog flex min-w-[24rem] flex-col rounded-lg border" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow gap-4 p-4">
              <iconify-icon icon="fluent:key-20-filled" className="flex items-center justify-center translate-y-1 text-2xl" style={{ color: 'white' }}></iconify-icon>
              <div className="flex h-full flex-col gap-2">
                <div className="caption align-top text-xl font-bold">{t("ui-groq-api-key", "Groq API Key")}</div>
                Enter your Groq API key below. You can get one free at console.groq.com/keys.
              </div>
            </div>
            <div className="mx-2 mb-2">
              <div className="hw-textbox rounded-md px-2 py-1">
                <div className="inner flex items-center gap-2">
                  <input
                    className="w-full border-none bg-transparent text-inherit outline-none"
                    type="password"
                    placeholder="gsk_..."
                    id="synapse-key-input"
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full rounded-b-lg border-t px-2 py-4">
              <div className="ml-auto flex gap-2">
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                  onClick={() => {
                    const val = document.getElementById('synapse-key-input').value.trim()
                    if (val) {
                      localStorage.setItem('synapseai_key', val)
                      setHasOpenAIKey(true)
                    }
                    setShowSynapseKeyDialog(false)
                    setShowAiSettings(false)
                  }}>{t("dialog-ok", "Ok")}</button>
                <button className="hw-button relative flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 cursor-default"
                  onClick={() => setShowSynapseKeyDialog(false)}>{t("dialog-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingBookmark && <PendingBookmarkDialog />}

      {/* ImGui overlay is rendered in its own Electron window (F8) */}

      {showTestDialog && (
        <div className="flex h-full w-full items-center justify-center transition-colors select-none bg-black/50 pointer-events-auto z-[100]" style={{ position: 'fixed', inset: 0 }}>
          <div className="hw-dialog flex flex-col min-w-[24rem] rounded-lg" style={{ animation: '100ms ease-out 0s 1 normal forwards running elem-blur-in' }}>
            <div className="flex grow p-4 gap-4">
              <svg xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="text-2xl translate-y-1 iconify iconify--heroicons" width="1em" height="1em" viewBox="0 0 24 24" style={{ color: 'red' }}>
                <path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0a9 9 0 0 1 18 0m-9 3.75h.008v.008H12z"></path>
              </svg>
              <div className="flex flex-col h-full gap-2">
                <div className="caption text-xl font-bold align-top">Warning box</div>
                <div>This is a test of <strong>rich</strong> <i>dialog boxes.</i></div>
              </div>
            </div>
            <div className="inputs flex h-16 w-full px-2 py-4 rounded-b-lg border-t">
              <div className="flex gap-2 ml-auto">
                <button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none cursor-default" onClick={() => setShowTestDialog(false)}>Yes</button>
                <button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none cursor-default" onClick={() => setShowTestDialog(false)}>No</button>
                <button className="hw-button relative flex items-center justify-center gap-1 px-2 py-1 rounded-md select-none cursor-default" onClick={() => setShowTestDialog(false)}>{t("ui-cancel", "Cancel")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default App
