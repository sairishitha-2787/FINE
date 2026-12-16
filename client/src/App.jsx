import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import WelcomeScreen from './screens/WelcomeScreen'
import LoginScreen from './screens/LoginScreen'
import SignupScreen from './screens/SignupScreen'
import OnboardingScreen from './screens/OnboardingScreen'
import DashboardScreen from './screens/DashboardScreen'
import LogScreen from './screens/LogScreen'
import TransactionsScreen from './screens/TransactionsScreen'
import PatternsScreen from './screens/PatternsScreen'
import WeeklyReportScreen from './screens/WeeklyReportScreen'
import SettingsScreen from './screens/SettingsScreen'
import AppShell from './components/ui/AppShell'
import CastScreen from './screens/dev/CastScreen' // DEV ONLY: remove before demo

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token')
  return token ? children : <Navigate to="/login" replace />
}

function PublicAuthRoute({ children }) {
  const token = localStorage.getItem('token')
  return token ? <Navigate to="/dashboard" replace /> : children
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<WelcomeScreen />} />
        <Route path="/login" element={<PublicAuthRoute><LoginScreen /></PublicAuthRoute>} />
        <Route path="/signup" element={<PublicAuthRoute><SignupScreen /></PublicAuthRoute>} />
        <Route path="/onboarding" element={<ProtectedRoute><OnboardingScreen /></ProtectedRoute>} />
        {/* Logged-in screens share the AppShell (bottom TabBar on phones, sidebar from 768px) */}
        <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          <Route path="/dashboard"     element={<DashboardScreen />} />
          <Route path="/log"           element={<LogScreen />} />
          <Route path="/transactions"  element={<TransactionsScreen />} />
          <Route path="/patterns"      element={<PatternsScreen />} />
          <Route path="/weekly-report" element={<WeeklyReportScreen />} />
          <Route path="/settings"      element={<SettingsScreen />} />
        </Route>
        <Route path="/dev/cast" element={<CastScreen />} /> {/* DEV ONLY: remove before demo */}
      </Routes>
    </BrowserRouter>
  )
}

export default App
