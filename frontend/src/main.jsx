import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import './styles/base.css'
import './styles/components.css'
import './styles/views.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* useTransitions={false}: los filtros ligados a la URL (select, checkbox) no "rebotan" mientras se confirma la navegación */}
    <BrowserRouter useTransitions={false}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
