import React, { useState, useEffect } from 'react';
import { MapPin, Clock, AlertCircle, CheckCircle, Phone, Bell, LogOut } from 'lucide-react';
import ChildTransportStatus from './ChildTransportStatus';
import DoNotPickUpModal from './DoNotPickUpModal';
import NotificationCenter from './NotificationCenter';
import ParentErrorBoundary from '../errors/ParentErrorBoundary';

export default function ParentDashboard() {
  const [children, setChildren] = useState([]);
  const [selectedChild, setSelectedChild] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDoNotPickUp, setShowDoNotPickUp] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [error, setError] = useState<any>(null);

  useEffect(() => {
    fetchChildrenTransportInfo();
    subscribeToNotifications();
  }, []);

  const fetchChildrenTransportInfo = async () => {
    try {
      setError(null);
      setLoading(true);
      const parentId = localStorage.getItem('parent_id') || 1;
      const schoolId = localStorage.getItem('school_id') || 1;

      const response = await fetch(
        `/api/transportation/parent/children-transport?parent_id=${parentId}&school_id=${schoolId}`
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to fetch children's transport info`);
      }

      const data = await response.json();
      if (data.data && Array.isArray(data.data)) {
        setChildren(data.data);
        if (data.data.length > 0 && !selectedChild) {
          setSelectedChild(data.data[0].student_id);
        }
      } else {
        throw new Error('Invalid response format: expected array in data.data');
      }
      setLoading(false);
    } catch (err: any) {
      setError({
        title: 'Failed to Load Transport Information',
        message: err.message || 'Unable to fetch children transport details',
        code: 'FETCH_ERROR',
        timestamp: new Date().toISOString(),
        endpoint: '/api/transportation/parent/children-transport',
        expected: 'Array of child transport assignments with current status',
        suggestion: 'Check your internet connection or contact support if this persists'
      });
      setLoading(false);
    }
  };

  const subscribeToNotifications = () => {
    // This would connect to WebSocket or Server-Sent Events in production
    // For now, polling every 30 seconds
    const interval = setInterval(async () => {
      try {
        const parentId = localStorage.getItem('parent_id') || 1;
        const response = await fetch(
          `/api/transportation/notifications?parent_id=${parentId}&unread=true`
        );
        if (response.ok) {
          const data = await response.json();
          setNotifications(data.data || []);
        }
      } catch (err) {
        console.error('Notification fetch error:', err);
      }
    }, 30000);

    return () => clearInterval(interval);
  };

  const handleDoNotPickUp = async (childId: number, reason: string, recurring: boolean) => {
    try {
      const parentId = localStorage.getItem('parent_id') || 1;
      const schoolId = localStorage.getItem('school_id') || 1;

      const response = await fetch('/api/transportation/parent/do-not-pickup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: childId,
          parent_id: parentId,
          school_id: schoolId,
          reason,
          is_recurring: recurring,
          request_date: new Date().toISOString().split('T')[0]
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to submit request: ${response.status}`);
      }

      setShowDoNotPickUp(false);
      fetchChildrenTransportInfo();
      alert('Request submitted successfully. The driver has been notified.');
    } catch (err: any) {
      setError({
        title: 'Failed to Submit Do Not Pick Up Request',
        message: err.message,
        code: 'SUBMIT_REQUEST_ERROR',
        timestamp: new Date().toISOString(),
        endpoint: '/api/transportation/parent/do-not-pickup',
        expected: 'Successful request submission with confirmation',
        suggestion: 'Try again or contact the school if this continues'
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-purple-50 to-pink-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p className="text-gray-700">Loading your children's transport information...</p>
        </div>
      </div>
    );
  }

  const currentChild = children.find(c => c.student_id === selectedChild);
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <ParentErrorBoundary error={error} onDismiss={() => setError(null)}>
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-100 p-6">
        <div className="max-w-7xl mx-auto">
          
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-4xl font-bold text-gray-800">Parent Dashboard</h1>
              <p className="text-gray-600 mt-2">Monitor your child's transport in real-time</p>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-3 bg-white rounded-full shadow hover:shadow-lg transition"
              >
                <Bell size={24} className="text-purple-600" />
                {unreadCount > 0 && (
                  <span className="absolute top-0 right-0 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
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
          </div>

          {/* Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Left: Children Selection */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">Your Children</h2>
              <div className="space-y-3">
                {children.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No children assigned to transport</p>
                ) : (
                  children.map(child => (
                    <div
                      key={child.student_id}
                      onClick={() => setSelectedChild(child.student_id)}
                      className={`p-4 rounded-lg border-2 cursor-pointer transition ${
                        selectedChild === child.student_id
                          ? 'bg-purple-50 border-purple-600'
                          : 'bg-gray-50 border-gray-200 hover:border-purple-400'
                      }`}
                    >
                      <p className="font-semibold text-gray-800">{child.student_name}</p>
                      <p className="text-sm text-gray-600 mt-1">Route: {child.route_name}</p>
                      <div className="mt-2 flex items-center space-x-2">
                        {child.transport_status === 'picked_up' ? (
                          <CheckCircle size={16} className="text-green-600" />
                        ) : (
                          <AlertCircle size={16} className="text-yellow-600" />
                        )}
                        <p className="text-xs font-semibold text-gray-700">
                          {child.transport_status === 'picked_up' ? 'Picked Up' : 'Waiting'}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Center: Real-time Status */}
            {currentChild && (
              <div className="lg:col-span-2">
                <ChildTransportStatus child={currentChild} />
              </div>
            )}
          </div>

          {/* Action Buttons */}
          {currentChild && (
            <div className="mt-8 flex gap-4">
              <button
                onClick={() => setShowDoNotPickUp(true)}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg font-semibold transition"
              >
                Do Not Pick Up Today
              </button>
              <button
                onClick={fetchChildrenTransportInfo}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-semibold transition"
              >
                Refresh Status
              </button>
            </div>
          )}
        </div>

        {/* Modals */}
        {showDoNotPickUp && (
          <DoNotPickUpModal
            child={currentChild}
            onClose={() => setShowDoNotPickUp(false)}
            onSubmit={handleDoNotPickUp}
          />
        )}

        {showNotifications && (
          <NotificationCenter
            notifications={notifications}
            onClose={() => setShowNotifications(false)}
          />
        )}
      </div>
    </ParentErrorBoundary>
  );
}
