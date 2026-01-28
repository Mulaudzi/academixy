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

interface DriverErrorBoundaryProps {
  children?: React.ReactNode;
  error: ErrorBoundaryError | null;
  onDismiss: () => void;
}

export default function DriverErrorBoundary({ children, error, onDismiss }: DriverErrorBoundaryProps) {
  return (
    <>
      {children}
      {error && <ErrorDisplay error={error} onDismiss={onDismiss} />}
    </>
  );
}
