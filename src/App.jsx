import { Routes, Route, Navigate } from 'react-router-dom'
import SetupScreen    from './screens/SetupScreen/SetupScreen'
import DashboardScreen from './screens/DashboardScreen/DashboardScreen'

import './App.css'

/* Version affichée en bas à droite : à changer ici à chaque nouvelle version */
const APP_VERSION = '3.2'

export default function App() {
  return (
    <div className="app-container">
      <Routes>
        <Route path="/"              element={<SetupScreen />} />
        <Route path="/dashboard"     element={<DashboardScreen />} />

        <Route path="*"              element={<Navigate to="/" replace />} />
      </Routes>
      <span className="app-version">Version {APP_VERSION}</span>
    </div>
  )
}
