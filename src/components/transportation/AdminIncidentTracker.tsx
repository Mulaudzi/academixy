import { toast } from "sonner";
import { useRequestLease } from '@/hooks/useRequestLease';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
interface Incident { id: number; title: string; description: string; driver_name: string; route_name: string; incident_date: string; severity: string; status: string; resolution_notes?: string; }
import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, CheckCircle, Clock, Filter } from 'lucide-react';

export default function AdminIncidentTracker() {
  const {user,currentSchoolId}=useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const scope=`${user?.id ?? 'anonymous'}:${currentSchoolId}:${filterStatus}`;
  const begin=useRequestLease(scope);
  const [loadedScope,setLoadedScope]=useState('');
  const [loadError,setLoadError]=useState('');
  const [selectedIncident, setSelectedIncident] = useState<Incident>(null);
  const [resolution, setResolution] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchIncidents = useCallback(async () => {
    if (!user?.id) return;
    const lease=begin(); if(!lease.current())return; setLoading(true); setLoadError('');
    try {
      const query=filterStatus!=='all'?`&status=${encodeURIComponent(filterStatus)}`:'';
      const response=await fetch(`/api/transportation/incidents?school_id=${currentSchoolId}${query}`,{signal:lease.signal,headers:{Authorization:`Bearer ${api.getToken()}`}});
      if (!response.ok) throw new Error(`Incident read failed (${response.status})`);
      const data=await response.json();
      if (lease.current()) {setIncidents(data.data || []);setLoadedScope(scope);}
    } catch(error) {if(lease.current())setLoadError(error instanceof Error?error.message:'Incident read failed');}
    finally {if(lease.current())setLoading(false);lease.finish();}
  }, [user?.id, currentSchoolId, filterStatus, begin, scope]);
  useEffect(() => {setSelectedIncident(null);void fetchIncidents();}, [fetchIncidents]);

  const handleResolveIncident = async (incidentId: number) => {
    const lease=begin('action');
    if(!lease.current())return;
    if (!resolution.trim()) {
      toast('Please enter a resolution');
      return;
    }

    try {
      const response = await fetch(`/api/transportation/incidents/${incidentId}/resolve`, {
        method: 'POST', signal: lease.signal,
        headers: { 'Content-Type': 'application/json', Authorization:`Bearer ${api.getToken()}` },
        body: JSON.stringify({
          resolution_notes: resolution,
          resolved_by: localStorage.getItem('user_id') || 'admin'
        })
      });

      if (!response.ok) throw new Error(`Transport action failed (${response.status})`);
      if (lease.current()) {
        setResolution('');
        setSelectedIncident(null);
        fetchIncidents();
      }
    } catch (err) {
      if(lease.current())setLoadError(err instanceof Error?err.message:'Incident action failed');
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
        return 'text-red-700 bg-red-100';
      case 'high':
        return 'text-orange-700 bg-orange-100';
      case 'medium':
        return 'text-yellow-700 bg-yellow-100';
      case 'low':
        return 'text-blue-700 bg-blue-100';
      default:
        return 'text-gray-700 bg-gray-100';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'resolved':
        return <CheckCircle size={16} className="text-green-600" />;
      case 'pending':
        return <Clock size={16} className="text-yellow-600" />;
      default:
        return <AlertTriangle size={16} className="text-red-600" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-2 mb-6">
        <AlertTriangle size={24} className="text-red-600" />
        <h3 className="text-2xl font-bold text-gray-800">Incident Tracker</h3>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <div className="flex items-center space-x-2 mb-4">
          <Filter size={18} className="text-gray-600" />
          <span className="font-semibold text-gray-700">Filter by Status</span>
        </div>
        <div className="flex space-x-2">
          {['all', 'pending', 'resolved'].map(status => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-4 py-2 rounded-lg font-semibold transition ${
                filterStatus === status
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-4">
        {loading ? (
          <p className="text-gray-600 py-8 text-center">Loading incidents...</p>
        ) : loadError ? (<p role="alert">{loadError}<button onClick={()=>void fetchIncidents()}>Retry incidents</button></p>) : incidents.length === 0 ? (
          <p className="text-gray-600 py-8 text-center">No incidents found</p>
        ) : (
          (loadedScope===scope?incidents:[]).map(incident => (
            <div
              key={incident.id}
              className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition cursor-pointer"
              onClick={() => setSelectedIncident(incident)}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-start space-x-3">
                  {getStatusIcon(incident.status)}
                  <div>
                    <h4 className="font-bold text-gray-800 text-lg">{incident.title}</h4>
                    <p className="text-sm text-gray-600 mt-1">{incident.description}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getSeverityColor(incident.severity)}`}>
                    {incident.severity || 'Medium'}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-600 mt-4 pt-4 border-t border-gray-200">
                <div>
                  <p className="text-xs text-gray-500">Driver</p>
                  <p className="font-semibold text-gray-800">{incident.driver_name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Date</p>
                  <p className="font-semibold text-gray-800">{new Date(incident.incident_date).toLocaleDateString()}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Route</p>
                  <p className="font-semibold text-gray-800">{incident.route_name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Status</p>
                  <p className="font-semibold text-gray-800 capitalize">{incident.status || 'Pending'}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Incident Detail Modal */}
      {selectedIncident && loadedScope===scope && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-96 overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-2xl font-bold text-gray-800">{selectedIncident.title}</h3>
                <p className="text-sm text-gray-600">{selectedIncident.description}</p>
              </div>
              <button
                onClick={() => setSelectedIncident(null)}
                className="text-gray-600 hover:text-gray-800 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-600 text-xs">Incident Date</p>
                <p className="font-semibold">{new Date(selectedIncident.incident_date).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Severity</p>
                <p className={`font-semibold ${getSeverityColor(selectedIncident.severity)}`}>
                  {selectedIncident.severity}
                </p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Driver</p>
                <p className="font-semibold">{selectedIncident.driver_name}</p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Route</p>
                <p className="font-semibold">{selectedIncident.route_name}</p>
              </div>
            </div>

            {selectedIncident.status?.toLowerCase() !== 'resolved' && (
              <div className="border-t pt-4">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Resolution Notes
                </label>
                <textarea
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  placeholder="Enter resolution details..."
                  className="w-full border border-gray-300 rounded px-3 py-2 text-gray-700 resize-none h-24"
                />
                <button
                  onClick={() => handleResolveIncident(selectedIncident.id)}
                  className="mt-3 w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-semibold transition"
                >
                  Mark as Resolved
                </button>
              </div>
            )}

            {selectedIncident.status?.toLowerCase() === 'resolved' && (
              <div className="bg-green-50 border border-green-200 rounded p-4">
                <p className="text-sm text-green-700">
                  <strong>Resolved:</strong> {selectedIncident.resolution_notes}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
