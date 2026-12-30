import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// The app loaded, so index.html can start counting from zero the next time it doesn't.
try {
  sessionStorage.removeItem('myt.reloads')
} catch {
  // no storage, no count
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
