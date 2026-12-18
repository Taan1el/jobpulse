import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/red-hat-mono'
import './styles/tokens.css'
import './index.css'
import App from './App.tsx'
import { registerOffline } from './local/offline'
import { UpdateNotice } from './local/UpdateNotice'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UpdateNotice />
    <App />
  </StrictMode>,
)

registerOffline()
