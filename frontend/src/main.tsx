import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import App from './App.tsx'
import { AuthProvider } from './context/AuthContext'
import { MemberProvider } from './context/MemberProvider'
import './index.css'

// Makes the app installable and shows offline.html without a connection. It stores no API or account data.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/service-worker.js').catch(() => {}))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <MemberProvider>
          <App />
        </MemberProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
