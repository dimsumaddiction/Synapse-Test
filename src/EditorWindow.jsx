import './index.css'
import { useEffect, useState, useRef, useMemo } from 'react'
import { Editor } from '@monaco-editor/react'
import './styles/hollywood-base.css'
import 'iconify-icon'
import { applyTheme } from './themeloader'
import { setupMonacoProviders } from './monacoSetup'

function readEditorSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('synapse_settings') || '{}')
    return {
      fontSize:     s.fontSize      ?? 19,
      ligatures:    s.ligatures     ?? false,
      minimap:      s.minimap       ?? 1,
      smoothCursor: s.smoothCursor  ?? true,
      smoothMovement: s.smoothMovement ?? false,
      wordWrap:     s.wordWrap      ?? false,
      tabLength:    s.tabLength     ?? 4,
      stickyScroll: s.stickyScroll  ?? false,
      luaLSP:       s.luaLSP        ?? true,
      editorScrollSpeed: s.editorScrollSpeed ?? 3,
    }
  } catch { return {} }
}

function EditorWindow() {
  const [content, setContent] = useState('')
  const [title, setTitle] = useState('Untitled')
  const [settings, setSettings] = useState(readEditorSettings)
  const editorRef = useRef(null)
  const tabIdRef = useRef(null)
  const updateTimer = useRef(null)

  useEffect(() => {
    return setupMonacoProviders()
  }, [])

  useEffect(() => {
    const applyEditorTheme = async (themeName = null) => {
      try {
        const theme = themeName || await window.electron?.getCurrentThemeId?.() || 'hollywood-classic'
        await applyTheme(theme)
      } catch {}
      document.documentElement.style.height = '100%'
      document.body.style.height = '100%'
      document.body.style.margin = '0'
      const root = document.getElementById('root')
      if (root) { root.style.height = '100%'; root.style.overflow = 'hidden' }
    }

    applyEditorTheme()

    const unsubTheme = window.electron?.onThemeChange?.((t) => applyEditorTheme(t))

    window.electron?.editorGetContent?.().then(data => {
      if (!data) return
      setContent(data.content || '')
      setTitle(data.title || 'Untitled')
      tabIdRef.current = data.tabId
    }).catch(() => {})

    const unsubUpdate = window.electron?.onEditorPush?.((data) => {
      if (editorRef.current && data.content !== editorRef.current.getValue()) {
        editorRef.current.setValue(data.content)
      }
    })

    const onStorage = (e) => {
      if (e.key === 'synapse_settings') setSettings(readEditorSettings())
    }
    window.addEventListener('storage', onStorage)

    return () => {
      if (unsubTheme) unsubTheme()
      if (unsubUpdate) unsubUpdate()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const handleChange = (val) => {
    clearTimeout(updateTimer.current)
    updateTimer.current = setTimeout(() => {
      window.electron?.editorUpdate?.({ tabId: tabIdRef.current, content: val || '' })
    }, 300)
  }

  const editorOptions = useMemo(() => ({
    fontSize: settings.fontSize,
    fontFamily: '"SF Mono", Monaco, Menlo, Consolas, monospace',
    fontLigatures: settings.ligatures,
    minimap: { enabled: settings.minimap !== 0, side: settings.minimap === 2 ? 'left' : 'right' },
    wordWrap: settings.wordWrap ? 'on' : 'off',
    tabSize: settings.tabLength,
    stickyScroll: { enabled: settings.stickyScroll },
    cursorSmoothCaretAnimation: settings.smoothCursor ? 'on' : 'off',
    mouseWheelScrollSensitivity: settings.editorScrollSpeed,
    quickSuggestions: settings.luaLSP,
    suggestOnTriggerCharacters: settings.luaLSP,
    parameterHints: { enabled: settings.luaLSP },
    scrollBeyondLastLine: false,
    automaticLayout: true,
    lineNumbers: 'on',
  }), [settings])

  return (
    <div id="editor-body" className="flex flex-col w-full h-full">
      <div className="hw-titlebar flex items-center w-full h-8 shrink-0">
        <div id="titlebar-middle-text" className="pl-2 text-sm truncate">{title}</div>
        <div id="controls" className="flex ml-auto z-10">
          <div className="control p-2 cursor-pointer" onClick={() => window.electron?.editorExecute?.()}>
            <iconify-icon icon="fluent:play-20-filled" className="flex items-center justify-center"></iconify-icon>
          </div>
          <div className="control p-2 cursor-pointer" onClick={() => window.electron?.editorMinimize?.()}>
            <svg aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 16 16"><path fill="currentColor" d="M3 8a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8"/></svg>
          </div>
          <div className="control p-2 cursor-pointer" onClick={() => window.electron?.editorMaximize?.()}>
            <svg aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 16 16"><path fill="currentColor" d="M4.5 3A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 11.5 3zm0 1h7a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5"/></svg>
          </div>
          <div className="control p-2 cursor-pointer" onClick={() => window.electron?.editorClose?.()}>
            <svg aria-hidden="true" role="img" width="1em" height="1em" viewBox="0 0 16 16"><path fill="currentColor" d="m2.589 2.716l.057-.07a.5.5 0 0 1 .638-.057l.07.057L8 7.293l4.646-4.647a.5.5 0 0 1 .708.708L8.707 8l4.647 4.646a.5.5 0 0 1 .057.638l-.057.07a.5.5 0 0 1-.638.057l-.07-.057L8 8.707l-4.646 4.647a.5.5 0 0 1-.708-.708L7.293 8L2.646 3.354a.5.5 0 0 1-.057-.638l.057-.07z"/></svg>
          </div>
        </div>
      </div>
      <div className="flex grow overflow-hidden">
        <Editor
          defaultLanguage="lua"
          value={content}
          onChange={handleChange}
          onMount={(editor) => { editorRef.current = editor }}
          options={editorOptions}
          theme="synapse"
        />
      </div>
    </div>
  )
}

export default EditorWindow
