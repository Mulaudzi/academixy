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

interface ParentErrorBoundaryProps {
  children?: React.ReactNode;
  error: ErrorBoundaryError | null;
  onDismiss: () => void;
}

export default function ParentErrorBoundary({ children, error, onDismiss }: ParentErrorBoundaryProps) {
  return (
    <>
      {children}
      {error && <ErrorDisplay error={error} onDismiss={onDismiss} />}
    </>
  );
}
