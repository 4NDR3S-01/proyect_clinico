import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { DesignSystemPage } from './DesignSystemPage'

// Catálogo interno de componentes. Solo se sirve en desarrollo (design-system.html).
createRoot(document.getElementById('root')!).render(<StrictMode><DesignSystemPage/></StrictMode>)
