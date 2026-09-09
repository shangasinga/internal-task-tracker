import { Navigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/AuthContext';
import Spinner from '../../../components/Spinner';
import AccountDisabled from '../pages/AccountDisabled';

/** Allows authenticated users who have been deactivated. */
export default function AccountDisabledRoute() {
  const { currentUser, isActive, loading, userProfile } = useAuth();

  if (loading) return <Spinner />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (userProfile && isActive !== false) return <Navigate to="/dashboard" replace />;

  return <AccountDisabled />;
}
