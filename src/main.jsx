import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { getTrendingGames } from './api/games'

// Share the public request with Home while authentication initializes.
if (location.pathname === '/') getTrendingGames(1, 16).catch(() => {})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
