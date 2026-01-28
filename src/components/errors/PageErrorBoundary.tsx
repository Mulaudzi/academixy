import React, { ReactNode, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface PageErrorBoundaryProps {
  children: ReactNode;
  pageName?: string;
}

interface ErrorState {
  hasError: boolean;
  error?: Error;
  errorInfo?: React.ErrorInfo;
}

export class PageErrorBoundary extends React.Component<PageErrorBoundaryProps, ErrorState> {
  constructor(props: PageErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Page Error Boundary caught:', error, errorInfo);
    this.setState(prev => ({
      ...prev,
      errorInfo
    }));
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background p-6">
          <Card className="max-w-2xl mx-auto mt-12 border-destructive">
            <CardHeader className="bg-destructive/5">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-6 h-6 text-destructive" />
                <CardTitle className="text-destructive">
                  {this.props.pageName ? `Error in ${this.props.pageName}` : 'Page Error'}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="bg-muted p-4 rounded-lg">
                <p className="text-sm font-mono text-foreground">
                  {this.state.error?.message || 'An unexpected error occurred'}
                </p>
              </div>

              {this.state.errorInfo && (
                <details className="cursor-pointer">
                  <summary className="text-sm text-muted-foreground hover:text-foreground font-medium">
                    Technical Details
                  </summary>
                  <pre className="mt-3 bg-muted p-3 rounded text-xs overflow-auto max-h-48 text-foreground/80">
                    {this.state.errorInfo.componentStack}
                  </pre>
                </details>
              )}

              <p className="text-sm text-muted-foreground">
                The page encountered an error. Try refreshing the page or go back to the dashboard.
              </p>

              <div className="flex gap-3 pt-4">
                <Button
                  variant="gold"
                  onClick={this.handleReset}
                  className="flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reload Page
                </Button>
                <Button
                  variant="outline"
                  onClick={() => window.history.back()}
                >
                  Go Back
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
