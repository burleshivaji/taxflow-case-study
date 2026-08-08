import React from 'react'
import ReactDOM from 'react-dom/client'
// Hash routing, deliberately: this ships as static files to any host, and a
// deep link like /returns/12/documents/88?page=2 has to work when someone
// pastes it, without a server rewriting unknown paths back to index.html.
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './state/AuthContext'
import { ToastProvider } from './components/ui'
import './styles/tokens.css'
import './styles/app.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </HashRouter>
  </React.StrictMode>,
)
