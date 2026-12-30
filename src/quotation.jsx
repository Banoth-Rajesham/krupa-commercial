import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import PublicQuotation from './views/PublicQuotation'
import PageGuard from './components/PageGuard'
import { keepSize } from './lib/screen'

keepSize()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PageGuard>
      <PublicQuotation />
    </PageGuard>
  </StrictMode>,
)
