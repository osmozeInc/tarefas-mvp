import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyThemeColor } from './contexts/AuthContext'

// Antes do primeiro render: evita piscar a cor padrão para quem usa outro tema
applyThemeColor()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
