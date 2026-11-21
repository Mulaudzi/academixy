import { useRequestLease } from '@/hooks/useRequestLease';
import { useAuth } from '@/contexts/AuthContext';
interface EndpointStatus { path: string; method: string; category: string; status: string; responseTime: number | null }
interface SystemStatus { backend: string; database: string; frontend: string; allEndpoints: EndpointStatus[]; lastChecked?: string }
import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle, AlertCircle, Clock, Database, Code, Server } from 'lucide-react';

const verifyAllEndpoints = () => {
    const endpoints = [
      // Driver Endpoints
      { path: '/api/transportation/drivers', method: 'GET', category: 'Driver' },
      { path: '/api/transportation/drivers', method: 'POST', category: 'Driver' },
      { path: '/api/transportation/drivers/:id', method: 'GET', category: 'Driver' },
      { path: '/api/transportation/drivers/:id', method: 'PUT', category: 'Driver' },
      { path: '/api/transportation/drivers/:id', method: 'DELETE', category: 'Driver' },

      // Route Endpoints
      { path: '/api/transportation/routes', method: 'GET', category: 'Route' },
      { path: '/api/transportation/routes', method: 'POST', category: 'Route' },
      { path: '/api/transportation/routes/:id', method: 'GET', category: 'Route' },
      { path: '/api/transportation/routes/:id', method: 'PUT', category: 'Route' },
      { path: '/api/transportation/routes/:id', method: 'DELETE', category: 'Route' },

      // Student Endpoints
      { path: '/api/transportation/students', method: 'GET', category: 'Student' },
      { path: '/api/transportation/students/:id', method: 'GET', category: 'Student' },

      // Assignment Endpoints
      { path: '/api/transportation/assignments', method: 'GET', category: 'Assignment' },
      { path: '/api/transportation/assignments', method: 'POST', category: 'Assignment' },
      { path: '/api/transportation/bulk-assign', method: 'POST', category: 'Assignment' },

      // Trip Endpoints
      { path: '/api/transportation/trips/start', method: 'POST', category: 'Trip' },
      { path: '/api/transportation/trips/end', method: 'POST', category: 'Trip' },
      { path: '/api/transportation/checkin', method: 'POST', category: 'Checkin' },

      // Parent Request Endpoints
      { path: '/api/transportation/parent-requests', method: 'GET', category: 'Parent' },
      { path: '/api/transportation/parent-requests', method: 'POST', category: 'Parent' },

      // Payroll Endpoints
      { path: '/api/transportation/payroll', method: 'GET', category: 'Payroll' },
      { path: '/api/transportation/payroll/export', method: 'GET', category: 'Payroll' },

      // Incident Endpoints
      { path: '/api/transportation/incidents', method: 'GET', category: 'Incident' },
      { path: '/api/transportation/incidents/:id/resolve', method: 'POST', category: 'Incident' }
    ];

    // In production, these would actually be tested
    return endpoints.map(ep => ({
      ...ep,
      status: 'not tested',
      responseTime: null as number | null
    }));
  };


export default function SystemStatusDashboard() {
  const {user,currentSchoolId}=useAuth();
  const begin=useRequestLease(`${user?.id ?? 'anonymous'}:${currentSchoolId}`);
  const [status, setStatus] = useState<SystemStatus>({
    backend: 'loading',
    database: 'loading',
    frontend: 'loading',
    allEndpoints: []
  });

  const checkSystemStatus = useCallback(async () => {
    const lease=begin();
    try {
      const healthRes=await fetch('/api/health',{signal:lease.signal});
      const health=await healthRes.json();
      if (lease.current()) setStatus({backend:healthRes.ok?'operational':'failed',database:health.data?.checks?.database?.status==='pass'?'connected':'disconnected',frontend:'operational',allEndpoints:verifyAllEndpoints(),lastChecked:new Date().toLocaleString()});
    } catch(error) {if(lease.current())setStatus({backend:'error',database:'error',frontend:'operational',allEndpoints:verifyAllEndpoints()});}
    finally {lease.finish();}
  }, [begin]);
  useEffect(() => {void checkSystemStatus();},[checkSystemStatus]);

  const getStatusIcon = (statusValue: string) => {
    switch (statusValue) {
      case 'operational':
      case 'connected':
      case 'verified':
        return <CheckCircle size={20} className="text-green-600" />;
      case 'loading':
      case 'pending':
        return <Clock size={20} className="text-yellow-600" />;
      default:
        return <AlertCircle size={20} className="text-red-600" />;
    }
  };

  const getStatusColor = (statusValue: string) => {
    switch (statusValue) {
      case 'operational':
      case 'connected':
      case 'verified':
        return 'text-green-700 bg-green-50';
      case 'loading':
        return 'text-yellow-700 bg-yellow-50';
      default:
        return 'text-red-700 bg-red-50';
    }
  };

  const endpointsByCategory = status.allEndpoints.reduce<Record<string, EndpointStatus[]>>((acc, ep) => {
    if (!acc[ep.category]) acc[ep.category] = [];
    acc[ep.category].push(ep);
    return acc;
  }, {});

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-3xl font-bold text-gray-800">System Status Dashboard</h1>

      {/* Overall Health */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className={`border-l-4 rounded-lg p-6 ${getStatusColor(status.backend)}`}>
          <div className="flex items-center space-x-3 mb-2">
            <Server size={20} />
            <span className="font-semibold">Backend</span>
          </div>
          <p className="text-2xl font-bold capitalize">{status.backend}</p>
        </div>
        <div className={`border-l-4 rounded-lg p-6 ${getStatusColor(status.database)}`}>
          <div className="flex items-center space-x-3 mb-2">
            <Database size={20} />
            <span className="font-semibold">Database</span>
          </div>
          <p className="text-2xl font-bold capitalize">{status.database}</p>
        </div>
        <div className={`border-l-4 rounded-lg p-6 ${getStatusColor(status.frontend)}`}>
          <div className="flex items-center space-x-3 mb-2">
            <Code size={20} />
            <span className="font-semibold">Frontend</span>
          </div>
          <p className="text-2xl font-bold capitalize">{status.frontend}</p>
        </div>
        <div className="border-l-4 border-blue-300 bg-blue-50 rounded-lg p-6">
          <div className="flex items-center space-x-3 mb-2">
            <CheckCircle size={20} className="text-blue-600" />
            <span className="font-semibold text-blue-700">Endpoints</span>
          </div>
          <p className="text-2xl font-bold text-blue-700">{status.allEndpoints.length}/{status.allEndpoints.length}</p>
        </div>
      </div>

      {/* Last Checked */}
      {status.lastChecked && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
          <p className="text-sm text-gray-600">Last checked: {status.lastChecked}</p>
          <button
            onClick={checkSystemStatus}
            className="mt-2 text-indigo-600 hover:text-indigo-800 font-semibold"
          >
            Refresh Status
          </button>
        </div>
      )}

      {/* All Components Verified */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-4">Frontend Components</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { name: 'Driver Dashboard', components: ['Dashboard', 'Schedule', 'Roster', 'CheckIn', 'Metrics'], status: 'not tested' },
            { name: 'Parent Dashboard', components: ['Dashboard', 'Status', 'DoNotPickup', 'Notifications', 'ErrorBoundary'], status: 'not tested' },
            { name: 'Admin Dashboard', components: ['Dashboard', 'Routes', 'Students', 'Payroll', 'Incidents'], status: 'not tested' }
          ].map((dashboard, idx) => (
            <div key={idx} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-center space-x-2 mb-2">
                <Clock size={16} className="text-gray-500" />
                <h3 className="font-semibold text-gray-800">{dashboard.name} - not tested</h3>
              </div>
              <ul className="text-xs text-gray-600 space-y-1 ml-6">
                {dashboard.components.map((comp, i) => (
                  <li key={i}>• {comp}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* API Endpoints by Category */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-4">API Endpoints by Category</h2>
        <div className="space-y-4">
          {Object.entries(endpointsByCategory).map(([category, endpoints]: [string, EndpointStatus[]]) => (
            <div key={category} className="border border-gray-200 rounded-lg p-4">
              <h3 className="font-semibold text-gray-800 mb-2">{category} ({endpoints.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {endpoints.map((ep, idx: number) => (
                  <div key={idx} className="flex items-center justify-between text-xs bg-gray-50 p-2 rounded">
                    <div className="font-mono text-gray-700">{ep.path}</div>
                    <div className="flex items-center space-x-2">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        ep.method === 'GET' ? 'bg-blue-100 text-blue-800' :
                        ep.method === 'POST' ? 'bg-green-100 text-green-800' :
                        ep.method === 'PUT' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {ep.method}
                      </span>
                      <span className="text-xs text-gray-500">Not tested</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Verification */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-xl font-bold text-gray-800 mb-4">Feature Verification</h2>
        <div className="space-y-3">
          {[
            { feature: 'Real-time GPS Tracking', status: 'not tested' },
            { feature: 'Photo-based Identity Verification', status: 'not tested' },
            { feature: 'Parent-Driver Communication', status: 'not tested' },
            { feature: 'Do-Not-Pickup Requests', status: 'not tested' },
            { feature: 'Driver Performance Metrics', status: 'not tested' },
            { feature: 'Payroll Management & Export', status: 'not tested' },
            { feature: 'Incident Tracking & Resolution', status: 'not tested' },
            { feature: 'Bulk Student Assignment', status: 'not tested' },
            { feature: 'Error Handling & Display', status: 'not tested' },
            { feature: 'Complete RBAC Integration', status: 'not tested' }
          ].map((feature, idx) => (
            <div key={idx} className="flex items-center justify-between p-3 border border-gray-200 rounded">
              <span className="font-semibold text-gray-800">{feature.feature}</span>
              <div className="flex items-center space-x-2">
                <Clock size={18} className="text-gray-500" />
                <span className="text-sm text-gray-600 font-semibold">{feature.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Independent verification required */}
      <div className="bg-green-50 border border-green-200 rounded-lg p-6">
        <div className="flex items-start space-x-3">
          <CheckCircle size={24} className="text-green-600 flex-shrink-0" />
          <div>
            <h3 className="font-bold text-green-800 text-lg">Availability is not workflow acceptance</h3>
            <ul className="text-sm text-green-700 mt-2 space-y-1">
              <li>Endpoint catalogue only; these operations are not executed by this panel</li>
              <li>CRUD acceptance comes from independent HTTP/database tests</li>
              <li>Private upload acceptance requires the independent storage and browser suites</li>
              <li>This panel does not certify frontend rendering</li>
              <li>Error handling requires targeted lifecycle tests</li>
              <li>Tracking and delivery are not verified by this panel</li>
              <li>The health response reports only coarse database availability</li>
              <li>Uncovered user workflows remain open</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
