import React from 'react';
import { AlertTriangle, X, ChevronDown, Copy, MessageCircle } from 'lucide-react';

interface ErrorBoundaryError {
  title: string;
  message: string;
  code?: string;
  timestamp?: string;
  endpoint?: string;
  expected?: string;
  suggestion?: string;
  stackTrace?: string;
}

interface ErrorDisplayProps {
  error: ErrorBoundaryError | null;
  onDismiss: () => void;
}

export default function ErrorDisplay({ error, onDismiss }: ErrorDisplayProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  if (!error) return null;

  const copyErrorDetails = () => {
    const details = `
ERROR REPORT
============
Title: ${error.title}
Code: ${error.code || 'UNKNOWN'}
Time: ${error.timestamp}

MESSAGE
-------
${error.message}

API ENDPOINT
-----------
${error.endpoint || 'N/A'}

EXPECTED RESULT
---------------
${error.expected || 'N/A'}

POSSIBLE CAUSES
---------------
${getCauses(error.code)}

RECOMMENDED FIXES
-----------------
${error.suggestion || 'Contact support for assistance'}

TROUBLESHOOTING STEPS
---------------------
${getTroubleshootingSteps(error.code)}
    `.trim();

    navigator.clipboard.writeText(details);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getCauses = (code?: string) => {
    const causes: { [key: string]: string } = {
      'FETCH_ERROR': '• Network connection issue\n• Invalid API endpoint\n• Server unreachable\n• CORS policy violation\n• Authentication token expired',
      'SUBMIT_REQUEST_ERROR': '• Invalid data format\n• Missing required fields\n• Server validation failure\n• Permission denied\n• Duplicate entry',
      'STATS_FETCH_ERROR': '• Database connection error\n• Incomplete data\n• Query timeout\n• Missing school_id parameter',
      'PARSE_ERROR': '• Malformed response from server\n• Invalid JSON\n• Unexpected data format',
      'VALIDATION_ERROR': '• Form inputs are invalid\n• Required fields empty\n• Data constraints violated',
    };
    return causes[code || 'UNKNOWN'] || '• Unknown cause - check network and server status\n• Enable browser console for more details';
  };

  const getTroubleshootingSteps = (code?: string) => {
    return `1. Check your internet connection
2. Refresh the page (Ctrl+R or Cmd+R)
3. Clear browser cache and cookies
4. Disable browser extensions
5. Try in Incognito/Private mode
6. Check browser console (F12) for more errors
7. If still failing, contact support with error code: ${code || 'UNKNOWN'}`;
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50 p-4">
      <div className="max-w-2xl mx-auto bg-red-50 border-2 border-red-500 rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-red-500 text-white p-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <AlertTriangle size={24} />
            <div>
              <h3 className="font-bold text-lg">{error.title}</h3>
              <p className="text-red-100 text-xs">{error.code} • {error.timestamp}</p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="text-red-100 hover:text-white transition"
          >
            <X size={24} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Error Message */}
          <div>
            <h4 className="font-semibold text-gray-800 mb-2">Error Message</h4>
            <div className="bg-red-100 border border-red-300 rounded p-3 font-mono text-sm text-red-900 break-words">
              {error.message}
            </div>
          </div>

          {/* Endpoint & Expected */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {error.endpoint && (
              <div>
                <h4 className="font-semibold text-gray-800 mb-2 text-sm">API Endpoint</h4>
                <code className="bg-gray-100 p-2 rounded text-xs block break-all">
                  {error.endpoint}
                </code>
              </div>
            )}
            {error.expected && (
              <div>
                <h4 className="font-semibold text-gray-800 mb-2 text-sm">Expected Result</h4>
                <code className="bg-blue-100 p-2 rounded text-xs block break-all">
                  {error.expected}
                </code>
              </div>
            )}
          </div>

          {/* Collapsible Details */}
          <div className="border-t pt-4">
            <button
              onClick={() => setExpanded(!expanded)}
              className="w-full flex items-center justify-between bg-gray-100 hover:bg-gray-200 p-3 rounded font-semibold transition"
            >
              <span>Troubleshooting & Fixes</span>
              <ChevronDown
                size={20}
                className={`transition ${expanded ? 'rotate-180' : ''}`}
              />
            </button>

            {expanded && (
              <div className="mt-4 space-y-4 bg-gray-50 p-4 rounded">
                {/* Possible Causes */}
                <div>
                  <h5 className="font-semibold text-gray-800 text-sm mb-2">Possible Causes</h5>
                  <ul className="text-sm text-gray-700 space-y-1 whitespace-pre-wrap font-mono">
                    {getCauses(error.code)}
                  </ul>
                </div>

                {/* Recommended Fixes */}
                {error.suggestion && (
                  <div className="border-t pt-4">
                    <h5 className="font-semibold text-gray-800 text-sm mb-2">Recommended Fix</h5>
                    <div className="bg-green-50 border-l-4 border-green-600 p-3 text-sm text-green-900">
                      {error.suggestion}
                    </div>
                  </div>
                )}

                {/* Troubleshooting Steps */}
                <div className="border-t pt-4">
                  <h5 className="font-semibold text-gray-800 text-sm mb-2">Troubleshooting Steps</h5>
                  <ol className="text-sm text-gray-700 space-y-1 list-decimal list-inside">
                    {getTroubleshootingSteps(error.code)
                      .split('\n')
                      .map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                  </ol>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-gray-100 p-4 flex items-center justify-between border-t">
          <div className="text-xs text-gray-600 font-mono">
            Code: {error.code || 'UNKNOWN'}
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={copyErrorDetails}
              className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded text-sm font-semibold transition"
            >
              <Copy size={16} />
              <span>{copied ? 'Copied!' : 'Copy Details'}</span>
            </button>
            <button
              onClick={() => window.open('https://support.academixy.com/contact', '_blank')}
              className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 rounded text-sm font-semibold transition"
            >
              <MessageCircle size={16} />
              <span>Support</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
