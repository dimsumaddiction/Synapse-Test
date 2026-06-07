import './index.css'
import { useEffect, useState, useRef } from 'react'
import './styles/hollywood-base.css'
import 'iconify-icon';
import { applyTheme } from './themeloader'

function ConsoleWindow() {
  const [messages, setMessages] = useState([])
  const [search, setSearch] = useState('')
  const [autoscroll, setAutoscroll] = useState(true)
  const contentsRef = useRef(null)
  const applyConsoleTheme = async (themeName = null) => {
    try {
      if (themeName) {
        await applyTheme(themeName)
      } else {
        const themeToLoad = await window.electron?.getCurrentThemeId?.()
        if (themeToLoad) {
          await applyTheme(themeToLoad)
        } else {
          await applyTheme('hollywood-classic')
        }
      }
    } catch (err) {
      console.error('Failed to apply console theme', err)
    }
    
    document.documentElement.style.height = '100%'
    document.body.style.height = '100%'
    document.body.style.margin = '0'
    const root = document.getElementById('root')
    if (root) { 
      root.style.height = '100%'
      root.style.overflow = 'hidden' 
    }
  }

  useEffect(() => {
    // Load initial theme
    applyConsoleTheme()
    
    // Listen for theme changes from main window
    const unsubscribe = window.electron?.onThemeChange?.((themeName) => {
      applyConsoleTheme(themeName)
    })

    const processMessages = (messageItems) => {
      let combinedLines = []
      messageItems.forEach(data => {
        if (data.type === 'output') {
          const text = typeof data.message === 'string' ? data.message : JSON.stringify(data.message)
          combinedLines.push(...text.split('\n').filter(l => l.trim().length > 0))
        }
      })

      const parsedLines = combinedLines.map((line, idx) => {
        let type = 'INFO'
        let color = 'white'
        if (line.includes('[PRINT]')) { type = 'PRINT'; color = 'var(--text-color)'; }
        else if (line.includes('[WARN]')) { type = 'WARN'; color = '#facc15'; }
        else if (line.includes('[ERROR]')) { type = 'ERROR'; color = '#f87171'; }
        else if (line.includes('[INFO]')) { type = 'INFO'; color = '#38bdf8'; }

        // Extract time and message content
        const match = line.match(/^(\d{2}:\d{2}:\d{2})\s--\s\[.*?\]\s(.*)$/);
        let time = '';
        let rawContent = line;
        
        if (match) {
          time = match[1];
          rawContent = match[2];
        } else {
          rawContent = line.replace(/\[(PRINT|WARN|ERROR|INFO)\]\s?/, '');
        }

        return { id: Date.now() + Math.random() + idx, text: rawContent, rawText: rawContent, time, type, color, count: 1 }
      })

      setMessages(prev => {
        let newMessages = [...prev]
        parsedLines.forEach(newLine => {
          const lastMsg = newMessages[newMessages.length - 1]
          if (lastMsg && lastMsg.rawText === newLine.rawText && lastMsg.type === newLine.type) {
            newMessages[newMessages.length - 1] = { 
              ...lastMsg, 
              count: (lastMsg.count || 1) + 1,
              time: newLine.time || lastMsg.time 
            }
          } else {
            newMessages.push(newLine)
          }
        })
        return newMessages
      })
    }

    if (window.electron?.getConsoleHistory) {
      window.electron.getConsoleHistory().then(history => {
        if (history && history.length > 0) processMessages(history)
      }).catch(() => {})
    }

    const unsubscribeMsg = window.electron?.onMsMessage?.((data) => processMessages([data]))
    
    const unsubscribeClear = window.electron?.onConsoleClear?.(() => setMessages([]))

    return () => {
      if (unsubscribe) unsubscribe()
      if (unsubscribeMsg) unsubscribeMsg()
      if (unsubscribeClear) unsubscribeClear()
    }
  }, [])

  useEffect(() => {
    if (autoscroll && contentsRef.current) {
      contentsRef.current.scrollTop = contentsRef.current.scrollHeight
    }
  }, [messages, autoscroll])

  const filteredMessages = search 
    ? messages.filter(m => m.text.toLowerCase().includes(search.toLowerCase()))
    : messages

  return (
    <div id="console-body" className="flex flex-col w-full h-full">
      <div className="hw-titlebar flex items-center w-full h-8 shrink-0">
        <div id="titlebar-middle-text" className="pl-2">Console</div>
        <div id="controls" className="flex ml-auto z-10">
          <div className="control p-2 cursor-pointer" id="ban_control_minimize" onClick={() => window.electron?.consoleMinimize?.()}>
            <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:subtract-16-regular" data-inline="false">
              <path fill="currentColor" d="M3 8a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8"></path>
            </svg>
          </div>
          <div className="control p-2 cursor-pointer" id="ban_control_maximize" onClick={() => window.electron?.consoleMaximize?.()}>
            <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:maximize-16-regular" data-inline="false">
              <path fill="currentColor" d="M4.5 3A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 11.5 3zm0 1h7a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5"></path>
            </svg>
          </div>
          <div className="control p-2 cursor-pointer" id="ban_control_restore" style={{ display: 'none' }}>
             <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:full-screen-maximize-16-regular" data-inline="false">
              <path fill="currentColor" d="M3.75 3a.75.75 0 0 0-.75.75V5.5a.5.5 0 0 1-1 0V3.75C2 2.784 2.784 2 3.75 2H5.5a.5.5 0 0 1 0 1zM10 2.5a.5.5 0 0 1 .5-.5h1.75c.966 0 1.75.784 1.75 1.75V5.5a.5.5 0 0 1-1 0V3.75a.75.75 0 0 0-.75-.75H10.5a.5.5 0 0 1-.5-.5M2.5 10a.5.5 0 0 1 .5.5v1.75c0 .414.336.75.75.75H5.5a.5.5 0 0 1 0 1H3.75A1.75 1.75 0 0 1 2 12.25V10.5a.5.5 0 0 1 .5-.5m11 0a.5.5 0 0 1 .5.5v1.75A1.75 1.75 0 0 1 12.25 14H10.5a.5.5 0 0 1 0-1h1.75a.75.75 0 0 0 .75-.75V10.5a.5.5 0 0 1 .5-.5"></path>
            </svg>
          </div>
          <div className="control p-2 cursor-pointer" id="ban_control_close" onClick={() => window.electron?.consoleClose?.()}>
            <svg xmlnsXlink="http://www.w3.org/1999/xlink" aria-hidden="true" role="img" className="iconify iconify--fluent" width="1em" height="1em" preserveAspectRatio="xMidYMid meet" viewBox="0 0 16 16" data-icon="fluent:dismiss-16-regular" data-inline="false">
              <path fill="currentColor" d="m2.589 2.716l.057-.07a.5.5 0 0 1 .638-.057l.07.057L8 7.293l4.646-4.647a.5.5 0 0 1 .708.708L8.707 8l4.647 4.646a.5.5 0 0 1 .057.638l-.057.07a.5.5 0 0 1-.638.057l-.07-.057L8 8.707l-4.646 4.647a.5.5 0 0 1-.708-.708L7.293 8L2.646 3.354a.5.5 0 0 1-.057-.638l.057-.07z"></path>
            </svg>
          </div>
        </div>
      </div>
      <div id="console" className="flex flex-col max-w-full max-h-full w-full h-full select-none overflow-hidden" style={{ flex: 1 }}>
        <div className="console-header flex w-full items-center gap-2 p-1 shrink-0 z-10" style={{  }}>
          <button className="hw-button flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 relative cursor-default" onClick={() => navigator.clipboard.writeText(filteredMessages.map(m => m.text).join('\n'))}>
            <iconify-icon icon="fluent:clipboard-20-filled" className="flex items-center justify-center"></iconify-icon>
            Copy
          </button>
          <button className="hw-button flex select-none items-center justify-center gap-1 rounded-md px-2 py-1 relative cursor-default" onClick={() => { setMessages([]); window.electron?.clearConsole?.() }}>
            <iconify-icon icon="fluent:eraser-20-filled" className="flex items-center justify-center"></iconify-icon>
            Clear
          </button>
          <div className="hw-textbox rounded-md px-2 py-1 grow">
            <div className="inner flex items-center gap-2 border px-1 py-0.5">
              <iconify-icon icon="fluent:search-20-filled" className="flex items-center justify-center ml-1"></iconify-icon>
              <input className="w-full border-none bg-transparent text-inherit outline-none" value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter outputs..." />
            </div>
          </div>
          <div 
            className={`hw-checkbox relative inline-flex items-center h-6 w-11 flex-shrink-0 rounded-full cursor-pointer border transition-colors duration-200 ease-in-out ${autoscroll ? 'on' : ''}`}
            onClick={() => setAutoscroll(!autoscroll)}
          >
            <div className={`${autoscroll ? 'translate-x-6' : 'translate-x-1'} pointer-events-none relative inline-block rounded-full h-4 w-4 transform bg-white shadow transition-all duration-200 ease-in-out`}></div>
          </div>
          <div className="pr-2">Autoscroll</div>
        </div>

        <div className="console-contents flex flex-col w-full p-1 overflow-auto gap-0.5" style={{ flex: 1, fontSize: '13px' }} ref={contentsRef}>
          {filteredMessages.map(msg => (
             <div key={msg.id} style={{ color: msg.color }} className="w-full break-all border-b border-white/5 py-1 px-2 flex items-start gap-2 select-text">
                {msg.time && <span className="opacity-50 shrink-0">({msg.time})</span>}
                <div className="inline-block">
                  <span>{msg.text}</span>
                  {msg.count > 1 && <span className="ml-2 opacity-50 relative" style={{top: '-1px'}}>x{msg.count}</span>}
                </div>
             </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default ConsoleWindow