import { toast } from "sonner";
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Clock, AlertCircle, CheckCircle, Phone, Bell, LogOut } from 'lucide-react';
import ChildTransportStatus from './ChildTransportStatus';
import DoNotPickUpModal from './DoNotPickUpModal';
import NotificationCenter from './NotificationCenter';
import ParentErrorBoundary from '../errors/ParentErrorBoundary';

export default function ParentDashboard() {
  const {user,currentSchoolId}=useAuth();
  const scope=`${user?.id ?? 'anonymous'}:${currentSchoolId}`;
  const begin=useRequestLease(scope);
  const [loadedScope,setLoadedScope]=useState('');
  const [children, setChildren] = useState([]);
  const [selectedChild, setSelectedChild] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDoNotPickUp, setShowDoNotPickUp] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [error, setError] = useState<{ title: string; message: string; code?: string; timestamp?: string; endpoint?: string; expected?: string; suggestion?: string }>(null);

  const fetchChildrenTransportInfo=useCallback(async()=>{
    if(!user?.id)return;
    const lease=begin();if(!lease.current())return;setError(null);setLoading(true);
    try{
      const parentId=localStorage.getItem('parent_id')||1;
      const response=await fetch(`/api/transportation/parent/children-transport?parent_id=${parentId}&school_id=${currentSchoolId}`,{signal:lease.signal,headers:{Authorization:`Bearer ${api.getToken()}`}});
      if(!response.ok)throw new Error(`HTTP ${response.status}: Failed to fetch children's transport info`);
      const data=await response.json();if(!Array.isArray(data.data))throw new Error('Invalid children transport response');
      if(lease.current()){setChildren(data.data);setLoadedScope(scope);setSelectedChild(current=>data.data.some((child:{student_id:number})=>child.student_id===current)?current:data.data[0]?.student_id??null);}
    }catch(error){if(lease.current())setError({title:'Failed to Load Transport Information',message:error instanceof Error?error.message:'Transport read failed'});}
    finally{if(lease.current())setLoading(false);lease.finish();}
  },[user?.id,currentSchoolId,begin,scope]);
  useEffect(()=>{setChildren([]);setSelectedChild(null);setNotifications([]);setShowDoNotPickUp(false);setShowNotifications(false);setError(null);void fetchChildrenTransportInfo();},[fetchChildrenTransportInfo]);
  useEffect(()=>{
    if(!user?.id)return;
    const lease=begin('notifications');let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try{
        const parentId=localStorage.getItem('parent_id')||1;
        const response=await fetch(`/api/transportation/notifications?parent_id=${parentId}&unread=true`,{signal:lease.signal,headers:{Authorization:`Bearer ${api.getToken()}`}});
        if(!response.ok)throw new Error(`Notification read failed (${response.status})`);
        const data=await response.json();if(lease.current())setNotifications(data.data||[]);
      }catch(error){if(lease.current())setError({title:'Notification read failed',message:error instanceof Error?error.message:'Read failed'});}
      finally{if(lease.current())timer=setTimeout(poll,30000);}
    };
    timer=setTimeout(poll,30000);
    return()=>{clearTimeout(timer);lease.cancel();lease.finish();};
  },[user?.id,begin]);

  const handleDoNotPickUp = async (childId: number, reason: string, recurring: boolean) => {
    const lease=begin('action');
    if(!lease.current())return;
    try {
      const parentId = localStorage.getItem('parent_id') || 1;
      const schoolId = currentSchoolId;

      const response = await fetch('/api/transportation/parent/do-not-pickup', {
        method: 'POST', signal: lease.signal,
        headers: { 'Content-Type': 'application/json', Authorization:`Bearer ${api.getToken()}` },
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

      if (!lease.current()) return;
      setShowDoNotPickUp(false);
      fetchChildrenTransportInfo();
      toast('Request submitted successfully. The driver has been notified.');
    } catch (err: unknown) {
      if(!lease.current())return;
      setError({
        title: 'Failed to Submit Do Not Pick Up Request',
        message: (err instanceof Error ? err.message : String(err)),
        code: 'SUBMIT_REQUEST_ERROR',
        timestamp: new Date().toISOString(),
        endpoint: '/api/transportation/parent/do-not-pickup',
        expected: 'Successful request submission with confirmation',
        suggestion: 'Try again or contact the school if this continues'
      });
    } finally {lease.finish();}
  };

  if (loading || (loadedScope!==scope && !error)) {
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
