import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import PublicRates from './views/PublicRates'
import { keepSize } from './lib/screen'

keepSize()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PublicRates />
  </StrictMode>,
)
