import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../../hooks/AuthContext'
import { usePermissions } from '../../../hooks/usePermissions'
import Spinner from '../../../components/Spinner'
import ProtectedRoute from './ProtectedRoutes'
import { normalizeRole } from '../../../constants/roles'

function RoleProtectedRoutes({ children, allowedRoles }) {
  const { currentUser, loading, isActive } = useAuth()
  const { role, loading: permLoading } = usePermissions()

  if (loading || permLoading) return <Spinner />
  if (!currentUser) return <Navigate to="/login" replace />
  if (isActive === false) return <Navigate to="/account-disabled" replace />

  if (allowedRoles?.length) {
    const normalized = normalizeRole(role)
    const allowed = allowedRoles.map((r) => normalizeRole(r))
    if (!allowed.includes(normalized) && !allowedRoles.includes(role)) {
      return <Navigate to="/unauthorized" replace />
    }
  }

  return <ProtectedRoute>{children}</ProtectedRoute>
}

export default RoleProtectedRoutes
