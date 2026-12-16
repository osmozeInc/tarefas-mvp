import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyThemeColor } from './contexts/AuthContext'
import { applyFontSize } from './services/fontSize'
import { migrateLegacyStorage } from './services/legacyStorage'

// Antes de qualquer leitura de cache ou tema
migrateLegacyStorage()

// Antes do primeiro render: evita piscar a cor e a fonte padrão para quem usa outras
applyThemeColor()
applyFontSize()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
