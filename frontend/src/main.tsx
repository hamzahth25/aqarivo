import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import App from './App.tsx'
import { AuthProvider } from './context/AuthContext'
import { MemberProvider } from './context/MemberProvider'
import './index.css'

// Added here and not in index.html, where a slow font server would hold up the whole page.
// Until the fonts arrive, the text uses the device's own fonts.
const fonts = document.createElement('link')
fonts.rel = 'stylesheet'
fonts.href =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap'
document.head.append(fonts)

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
