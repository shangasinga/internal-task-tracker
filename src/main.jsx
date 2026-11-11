import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import AuthProvider from './hooks/AuthContext.jsx'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import SectionErrorBoundary from './components/shared/SectionErrorBoundary.jsx'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SectionErrorBoundary label="BMS Tracker" showReload>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </SectionErrorBoundary>
  </StrictMode>,
)
