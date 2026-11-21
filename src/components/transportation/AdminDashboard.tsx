interface TransportStats { total_routes: number; active_drivers: number; assigned_students: number; open_incidents: number; }
import React, { useState, useEffect } from 'react';
import { BarChart, Users, Map, Settings, LogOut, AlertTriangle } from 'lucide-react';
import AdminRouteBuilder from './AdminRouteBuilder';
import AdminStudentAssignment from './AdminStudentAssignment';
import AdminPayrollDashboard from './AdminPayrollDashboard';
import AdminIncidentTracker from './AdminIncidentTracker';
import AdminErrorBoundary from '../errors/AdminErrorBoundary';

type Tab = 'overview' | 'routes' | 'students' | 'payroll' | 'incidents' | 'drivers';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<TransportStats>(null);
  const [error, setError] = useState<React.ComponentProps<typeof AdminErrorBoundary>['error']>(null);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      setError(null);
      const schoolId = localStorage.getItem('school_id') || 1;

      const response = await fetch(
        `/api/transportation/admin/dashboard-stats?school_id=${schoolId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to fetch dashboard statistics`);
      }

      const data = await response.json();
      setStats(data.data);
      setLoading(false);
    } catch (err: unknown) {
      setError({
        title: 'Failed to Load Dashboard Statistics',
        message: (err instanceof Error ? err.message : String(err)),
        code: 'STATS_FETCH_ERROR',
        timestamp: new Date().toISOString(),
        endpoint: '/api/transportation/admin/dashboard-stats',
        expected: 'Dashboard statistics with routes, drivers, students, incidents',
        suggestion: 'Refresh the page or contact technical support'
      });
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'overview' as Tab, label: 'Overview', icon: BarChart },
    { id: 'routes' as Tab, label: 'Routes', icon: Map },
    { id: 'students' as Tab, label: 'Students', icon: Users },
    { id: 'payroll' as Tab, label: 'Payroll', icon: Settings },
    { id: 'incidents' as Tab, label: 'Incidents', icon: AlertTriangle },
    { id: 'drivers' as Tab, label: 'Drivers', icon: Users }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-indigo-50 to-blue-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-700">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <AdminErrorBoundary error={error} onDismiss={() => setError(null)}>
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-blue-100 p-6">
        <div className="max-w-7xl mx-auto">
          
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-4xl font-bold text-gray-800">Transportation Admin</h1>
              <p className="text-gray-600 mt-2">Manage routes, drivers, students, and payroll</p>
            </div>
            <button
              onClick={() => {
                localStorage.clear();
                window.location.href = '/login';
              }}
              className="p-3 bg-red-500 hover:bg-red-600 text-white rounded-full shadow transition"
            >
              <LogOut size={24} />
            </button>
          </div>

          {/* Quick Stats */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-600 text-sm">Total Routes</p>
                <p className="text-3xl font-bold text-indigo-600">{stats.total_routes || 0}</p>
              </div>
              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-600 text-sm">Active Drivers</p>
                <p className="text-3xl font-bold text-green-600">{stats.active_drivers || 0}</p>
              </div>
              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-600 text-sm">Assigned Students</p>
                <p className="text-3xl font-bold text-blue-600">{stats.assigned_students || 0}</p>
              </div>
              <div className="bg-white rounded-lg shadow p-6">
                <p className="text-gray-600 text-sm">Open Incidents</p>
                <p className="text-3xl font-bold text-red-600">{stats.open_incidents || 0}</p>
              </div>
            </div>
          )}

          {/* Tab Navigation */}
          <div className="bg-white rounded-lg shadow mb-8 overflow-x-auto">
            <div className="flex border-b">
              {tabs.map(tab => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center space-x-2 px-6 py-4 font-semibold transition border-b-2 whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'border-indigo-600 text-indigo-600'
                        : 'border-transparent text-gray-600 hover:text-indigo-600'
                    }`}
                  >
                    <Icon size={20} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content */}
          <div className="bg-white rounded-lg shadow p-8">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-gray-800">Dashboard Overview</h2>
                <p className="text-gray-600">Select a tab above to manage transportation operations.</p>
              </div>
            )}

            {activeTab === 'routes' && <AdminRouteBuilder />}
            {activeTab === 'students' && <AdminStudentAssignment />}
            {activeTab === 'payroll' && <AdminPayrollDashboard />}
            {activeTab === 'incidents' && <AdminIncidentTracker />}
          </div>
        </div>
      </div>
    </AdminErrorBoundary>
  );
}
