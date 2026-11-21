import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/contexts/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Show loading state while checking auth
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role-based access if allowedRoles is specified
  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(user.role)) {
      // Redirect to dashboard with access denied message
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <>{children}</>;
};

// Higher-order component for role-based route protection
export const withRoleProtection = (
  WrappedComponent: React.ComponentType,
  allowedRoles: UserRole[]
) => {
  return function ProtectedComponent(props: Record<string, unknown>) {
    return (
      <ProtectedRoute allowedRoles={allowedRoles}>
        <WrappedComponent {...props} />
      </ProtectedRoute>
    );
  };
};

// Role-specific route guards
export const AdminOnlyRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['developer', 'master', 'admin']}>
    {children}
  </ProtectedRoute>
);

export const TeacherRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['developer', 'master', 'admin', 'teacher']}>
    {children}
  </ProtectedRoute>
);

export const StaffRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['developer', 'master', 'admin', 'staff']}>
    {children}
  </ProtectedRoute>
);

export const DeveloperOnlyRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute allowedRoles={['developer']}>
    {children}
  </ProtectedRoute>
);

export default ProtectedRoute;
