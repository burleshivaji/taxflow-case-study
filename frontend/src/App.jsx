import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './state/AuthContext'
import AppShell from './components/Shell'
import { LoadingBlock } from './components/ui'

import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import ClientHome from './pages/ClientHome'
import ReturnsList from './pages/ReturnsList'
import ReturnLayout from './pages/ReturnLayout'
import ReturnOverview from './pages/ReturnOverview'
import ReviewWorkspace from './pages/ReviewWorkspace'
import DocumentsPage from './pages/DocumentsPage'
import DocumentViewer from './pages/DocumentViewer'
import TasksPage from './pages/TasksPage'
import MessagesPage from './pages/MessagesPage'
import QuestionnairePage from './pages/QuestionnairePage'
import AIPage from './pages/AIPage'
import AIQueue from './pages/AIQueue'
import ClientTracker from './pages/ClientTracker'
import SearchPage from './pages/SearchPage'
import PermissionsPage from './pages/PermissionsPage'
import AdminPage from './pages/AdminPage'
import SystemPage from './pages/SystemPage'
import MyReturn from './pages/MyReturn'

function Protected({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <LoadingBlock rows={5} />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return children
}

/**
 * Guards a route that only firm staff have any business on. A client who
 * arrives by URL is returned to the return's overview — no error, no dead end,
 * just the screen they were actually looking for.
 */
function FirmOnly({ children, to }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  if (!user) return null
  if (user.side !== 'firm') {
    const base = pathname.replace(/\/(review|documents)\/?$/, '')
    return <Navigate to={to ? `${base}${to}` : base} replace />
  }
  return children
}

/** Sends each role to the landing page that answers *their* first question. */
function RoleHome() {
  const { user } = useAuth()
  if (!user) return null
  if (!user.has_completed_onboarding && user.side === 'client') return <Navigate to="/onboarding" replace />
  return <Navigate to={user.home} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/onboarding"
        element={
          <Protected>
            <Onboarding />
          </Protected>
        }
      />

      <Route
        element={
          <Protected>
            <AppShell />
          </Protected>
        }
      >
        <Route path="/" element={<RoleHome />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/home" element={<ClientHome />} />
        <Route path="/my-return" element={<MyReturn />} />

        <Route path="/returns" element={<ReturnsList />} />
        <Route path="/returns/:returnId" element={<ReturnLayout />}>
          <Route index element={<ReturnOverview />} />
          {/* Line-by-line review is firm work. A client typing this URL is
              sent back to their overview rather than shown a screen with no
              door into it. */}
          <Route path="review" element={<FirmOnly><ReviewWorkspace /></FirmOnly>} />
          {/* The client's documents live inside Messages; only firm staff get
              the standalone list with its processing states. */}
          <Route
            path="documents"
            element={<FirmOnly to="/messages?filter=documents"><DocumentsPage /></FirmOnly>}
          />
          <Route path="documents/:documentId" element={<DocumentViewer />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="questionnaire" element={<QuestionnairePage />} />
          <Route path="ai" element={<AIPage />} />
        </Route>

        {/* Cross-return views. Same components, no return scope. */}
        <Route path="/tasks" element={<TasksPage global />} />
        <Route path="/messages" element={<MessagesPage global />} />
        <Route path="/documents" element={<DocumentsPage global />} />
        {/* The administrator's read-only view of where every return has got
            to — she answers the phone without opening anyone's file. */}
        <Route path="/tracker" element={<ClientTracker />} />
        <Route path="/ai-queue" element={<AIQueue />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/permissions" element={<PermissionsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/system" element={<SystemPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
