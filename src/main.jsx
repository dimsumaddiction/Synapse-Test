import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ConsoleWindow from './Console.jsx'
import EditorWindow from './EditorWindow.jsx'

const windowType = new URLSearchParams(window.location.search).get('window')
  || (window.location.pathname.endsWith('Console.html') ? 'console' : null)
  || (window.location.pathname.endsWith('Editor.html') ? 'editor' : null)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {windowType === 'console' ? <ConsoleWindow />
     : windowType === 'editor' ? <EditorWindow />
     : <App />}
  </StrictMode>,
)