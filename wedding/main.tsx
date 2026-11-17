import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Wedding from './Wedding'
import 'lenis/dist/lenis.css'
import './wedding.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Wedding />
  </StrictMode>,
)
