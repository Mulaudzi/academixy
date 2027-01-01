import { createRoot, hydrateRoot } from 'react-dom/client'
import Landing from './Landing'
import './excellence.css'

export function renderCampus(){
  const root=document.getElementById('root')!
  if(root.querySelector('.ax-home')) hydrateRoot(root,<Landing />)
  else createRoot(root).render(<Landing />)
}
