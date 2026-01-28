import React from 'react';
import ErrorDisplay from './ErrorDisplay';

interface ErrorBoundaryError {
  title: string;
  message: string;
  code?: string;
  timestamp?: string;
  endpoint?: string;
  expected?: string;
  suggestion?: string;
}

interface AdminErrorBoundaryProps {
  children?: React.ReactNode;
  error: ErrorBoundaryError | null;
  onDismiss: () => void;
}

export default function AdminErrorBoundary({ children, error, onDismiss }: AdminErrorBoundaryProps) {
  return (
    <>
      {children}
      {error && <ErrorDisplay error={error} onDismiss={onDismiss} />}
    </>
  );
}
