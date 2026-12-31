import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './ios.css'
import App from './App.tsx'
import { applyIosPreview } from './lib/iosApp'

applyIosPreview(window.location.search)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
