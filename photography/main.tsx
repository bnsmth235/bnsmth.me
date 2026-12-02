import { createRoot } from 'react-dom/client'
import Gallery from './Gallery'
import 'lenis/dist/lenis.css'
import './photography.css'

createRoot(document.getElementById('root')!).render(<Gallery />)
