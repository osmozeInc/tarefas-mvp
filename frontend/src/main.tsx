import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyThemeColor } from './contexts/AuthContext'
import { migrateLegacyStorage } from './services/legacyStorage'

// Antes de qualquer leitura de cache ou tema
migrateLegacyStorage()

// Antes do primeiro render: evita piscar a cor padrão para quem usa outro tema
applyThemeColor()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
