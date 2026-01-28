import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Clock, Users, AlertCircle, CheckCircle, Camera, Phone, Navigation } from 'lucide-react';
import DriverScheduleCard from './DriverScheduleCard';
import StudentRosterCard from './StudentRosterCard';
import TripCheckInModal from './TripCheckInModal';
import PerformanceMetrics from './PerformanceMetrics';

export default function DriverDashboard() {
  const [activeTrip, setActiveTrip] = useState(null);
  const [todaySchedules, setTodaySchedules] = useState([]);
  const [studentRoster, setStudentRoster] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [gpsLocation, setGpsLocation] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);

  // Fetch driver data on mount
  useEffect(() => {
    fetchDashboardData();
    watchGPSLocation();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const driverId = localStorage.getItem('driver_id') || 1; // Mock for now
      const schoolId = localStorage.getItem('school_id') || 1;

      // Fetch today's schedules
      const scheduleResponse = await fetch(
        `/api/transportation/driver/today-schedule?driver_id=${driverId}&school_id=${schoolId}`
      );
      if (scheduleResponse.ok) {
        const schedules = await scheduleResponse.json();
        setTodaySchedules(schedules.data || []);
        if (schedules.data?.length > 0) {
          setActiveTrip(schedules.data[0].id);
        }
      }

      // Fetch student roster for current route
      if (activeTrip) {
        const rosterResponse = await fetch(
          `/api/transportation/students/roster?driver_id=${driverId}&schedule_id=${activeTrip}`
        );
        if (rosterResponse.ok) {
          const roster = await rosterResponse.json();
          setStudentRoster(roster.data || []);
        }
      }

      // Fetch performance metrics
      const metricsResponse = await fetch(
        `/api/transportation/driver/performance?driver_id=${driverId}`
      );
      if (metricsResponse.ok) {
        const data = await metricsResponse.json();
        setMetrics(data.data);
      }

      setLoading(false);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setLoading(false);
    }
  };

  const watchGPSLocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          setGpsLocation({
            latitude: parseFloat(latitude.toFixed(8)),
            longitude: parseFloat(longitude.toFixed(8)),
            accuracy,
            timestamp: new Date().toISOString()
          });
          updateMapLocation(latitude, longitude);
        },
        (error) => {
          console.error('GPS Error:', error);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 10000
        }
      );
    }
  };

  const updateMapLocation = (lat, lng) => {
    if (mapInstance) {
      mapInstance.setCenter([lng, lat]);
      mapInstance.flyTo({
        center: [lng, lat],
        zoom: 18,
        speed: 0.5
      });
    }
  };

  const handleCheckIn = async (studentId, event) => {
    try {
      const driverId = localStorage.getItem('driver_id') || 1;
      const schoolId = localStorage.getItem('school_id') || 1;

      const response = await fetch('/api/transportation/pickup/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schedule_id: activeTrip,
          driver_id: driverId,
          student_id: studentId,
          event_type: 'student_picked_up',
          school_id: schoolId,
          gps_latitude: gpsLocation?.latitude,
          gps_longitude: gpsLocation?.longitude,
          gps_accuracy: gpsLocation?.accuracy,
          photo_proof_path: event.photo || null,
          notes: event.notes || ''
        })
      });

      if (response.ok) {
        // Update student status
        setStudentRoster(prev =>
          prev.map(s =>
            s.id === studentId ? { ...s, picked_up: true, picked_up_time: new Date() } : s
          )
        );
        setCheckInOpen(false);
      }
    } catch (error) {
      console.error('Check-in error:', error);
    }
  };

  const handleStartTrip = async () => {
    try {
      const driverId = localStorage.getItem('driver_id') || 1;
      const response = await fetch('/api/transportation/driver/start-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schedule_id: activeTrip,
          driver_id: driverId,
          gps_latitude: gpsLocation?.latitude,
          gps_longitude: gpsLocation?.longitude
        })
      });

      if (response.ok) {
        fetchDashboardData();
      }
    } catch (error) {
      console.error('Error starting trip:', error);
    }
  };

  const handleEndTrip = async () => {
    try {
      const driverId = localStorage.getItem('driver_id') || 1;
      const response = await fetch('/api/transportation/driver/end-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schedule_id: activeTrip,
          driver_id: driverId,
          gps_latitude: gpsLocation?.latitude,
          gps_longitude: gpsLocation?.longitude,
          vehicle_condition_end: 'good'
        })
      });

      if (response.ok) {
        alert('Trip ended successfully');
        fetchDashboardData();
      }
    } catch (error) {
      console.error('Error ending trip:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-700">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  const currentSchedule = todaySchedules.find(s => s.id === activeTrip);
  const pickedUpCount = studentRoster.filter(s => s.picked_up).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">Driver Dashboard</h1>
          <p className="text-gray-600">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        {/* GPS Status & Quick Actions */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* GPS Status */}
            <div className="flex items-center space-x-3">
              <div className={`w-4 h-4 rounded-full ${gpsLocation ? 'bg-green-500' : 'bg-red-500'} animate-pulse`}></div>
              <div>
                <p className="text-sm text-gray-600">GPS Status</p>
                <p className="font-semibold text-gray-800">
                  {gpsLocation ? 'Active' : 'Inactive'}
                </p>
                {gpsLocation && (
                  <p className="text-xs text-gray-500">
                    Accuracy: ±{gpsLocation.accuracy.toFixed(0)}m
                  </p>
                )}
              </div>
            </div>

            {/* Current Trip Status */}
            {currentSchedule && (
              <div className="flex items-center space-x-3">
                <Navigation className="text-blue-600" size={24} />
                <div>
                  <p className="text-sm text-gray-600">Current Trip</p>
                  <p className="font-semibold text-gray-800">{currentSchedule.route_name}</p>
                  <p className="text-xs text-gray-500">
                    {pickedUpCount}/{studentRoster.length} students picked up
                  </p>
                </div>
              </div>
            )}

            {/* Trip Actions */}
            <div className="flex space-x-2">
              {currentSchedule?.status === 'scheduled' && (
                <button
                  onClick={handleStartTrip}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition"
                >
                  Start Trip
                </button>
              )}
              {currentSchedule?.status === 'in_progress' && (
                <button
                  onClick={handleEndTrip}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition"
                >
                  End Trip
                </button>
              )}
              <button
                onClick={() => setCheckInOpen(true)}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition"
              >
                Check In Student
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Schedule & Map */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Today's Schedule */}
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-4">Today's Schedule</h2>
              <div className="space-y-3">
                {todaySchedules.map(schedule => (
                  <DriverScheduleCard
                    key={schedule.id}
                    schedule={schedule}
                    active={schedule.id === activeTrip}
                    onClick={() => setActiveTrip(schedule.id)}
                  />
                ))}
              </div>
            </div>

            {/* Map Container */}
            <div className="bg-white rounded-lg shadow-lg overflow-hidden">
              <div id="map" className="w-full h-96 bg-gray-200 flex items-center justify-center">
                <div className="text-center">
                  <MapPin className="mx-auto text-gray-400 mb-2" size={48} />
                  <p className="text-gray-600">Map integration coming soon</p>
                  <p className="text-sm text-gray-500 mt-1">
                    Current location: {gpsLocation ? `${gpsLocation.latitude.toFixed(4)}, ${gpsLocation.longitude.toFixed(4)}` : 'Loading...'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Student Roster & Metrics */}
          <div className="space-y-6">
            
            {/* Student Roster */}
            <div>
              <h2 className="text-2xl font-bold text-gray-800 mb-4">Student Roster</h2>
              <StudentRosterCard
                students={studentRoster}
                onCheckIn={handleCheckIn}
              />
            </div>

            {/* Performance Metrics */}
            {metrics && (
              <PerformanceMetrics metrics={metrics} />
            )}
          </div>
        </div>
      </div>

      {/* Check-In Modal */}
      {checkInOpen && (
        <TripCheckInModal
          students={studentRoster.filter(s => !s.picked_up)}
          onClose={() => setCheckInOpen(false)}
          onSubmit={handleCheckIn}
          gpsLocation={gpsLocation}
        />
      )}
    </div>
  );
}
