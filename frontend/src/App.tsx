import { useQuery } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router'

import { getMe } from './api'
import AuthPage from './pages/AuthPage'
import CoursePage from './pages/CoursePage'
import HomePage from './pages/HomePage'

export default function App() {
  const me = useQuery({ queryKey: ['me'], queryFn: getMe, retry: false })

  if (me.isPending) return <p className="p-8">Loading...</p>
  if (me.isLoadingError) {
    return (
      <div role="alert" className="p-8">
        <p>ExamForge can't reach the server.</p>
        <button className="mt-2 underline" onClick={() => me.refetch()}>
          Try again
        </button>
      </div>
    )
  }

  const user = me.data
  const home = <Navigate to="/" replace />
  return (
    <Routes>
      <Route path="/" element={user ? <HomePage user={user} /> : <Navigate to="/login" replace />} />
      <Route
        path="/courses/:courseId"
        element={user ? <CoursePage /> : <Navigate to="/login" replace />}
      />
      <Route path="/login" element={user ? home : <AuthPage key="login" mode="login" />} />
      <Route path="/signup" element={user ? home : <AuthPage key="signup" mode="signup" />} />
      <Route path="*" element={home} />
    </Routes>
  )
}
