import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './AuthProvider.jsx'
import { useAuth } from './useAuth.js'
import AdminCommentsPage from './pages/AdminCommentsPage.jsx'
import AdminDashboardPage from './pages/AdminDashboardPage.jsx'
import AdminLayout from './pages/AdminLayout.jsx'
import AdminLoginPage from './pages/AdminLoginPage.jsx'
import AdminPostsPage from './pages/AdminPostsPage.jsx'
import BlogEditorPage from './pages/BlogEditorPage.jsx'
import BlogPage from './pages/BlogPage.jsx'
import HomePage from './pages/HomePage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import WriterDashboardPage from './pages/WriterDashboardPage.jsx'
import WriterLoginPage from './pages/WriterLoginPage.jsx'
import WriterSignupPage from './pages/WriterSignupPage.jsx'

function ProtectedAdmin() {
  const { token, user } = useAuth()
  if (token && user?.role === 'admin') return <AdminLayout />
  if (token && user?.role === 'writer') return <Navigate to="/writer" replace />
  return <Navigate to="/admin/login" replace />
}

function ProtectedWriter() {
  const { token, user } = useAuth()
  if (token && user?.role === 'writer') return <AdminLayout />
  if (token && user?.role === 'admin') return <Navigate to="/admin" replace />
  return <Navigate to="/login" replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/blog/:blogId" element={<BlogPage />} />
      <Route path="/login" element={<WriterLoginPage />} />
      <Route path="/signup" element={<WriterSignupPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<ProtectedAdmin />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="posts" element={<AdminPostsPage />} />
        <Route path="posts/new" element={<BlogEditorPage />} />
        <Route path="comments" element={<AdminCommentsPage />} />
      </Route>
      <Route path="/writer" element={<ProtectedWriter />}>
        <Route index element={<WriterDashboardPage />} />
        <Route path="posts/new" element={<BlogEditorPage />} />
        <Route path="posts/:blogId/edit" element={<BlogEditorPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
