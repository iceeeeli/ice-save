import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { guardNativeBackGesture } from './lib/motion'
import { initTheme } from './lib/theme'
import './styles/global.css'

initTheme()
guardNativeBackGesture()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
