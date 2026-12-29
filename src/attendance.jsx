import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import PublicAttendance from './views/PublicAttendance'
import PageGuard from './components/PageGuard'
import { keepSize } from './lib/screen'

keepSize()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PageGuard>
      <PublicAttendance />
    </PageGuard>
  </StrictMode>,
)
