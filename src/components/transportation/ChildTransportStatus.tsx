import React from 'react';
import { MapPin, Clock, Phone, AlertCircle, CheckCircle, Navigation } from 'lucide-react';

interface Child {
  student_id: number;
  student_name: string;
  route_name: string;
  transport_status: string;
  driver_name?: string;
  driver_phone?: string;
  current_latitude?: number;
  current_longitude?: number;
  estimated_arrival?: string;
  pickup_location?: string;
  dropoff_location?: string;
  vehicle_plate?: string;
}

interface ChildTransportStatusProps {
  child: Child;
}

export default function ChildTransportStatus({ child }: ChildTransportStatusProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'picked_up':
        return 'bg-green-100 border-green-500 text-green-800';
      case 'on_way':
        return 'bg-blue-100 border-blue-500 text-blue-800';
      case 'waiting':
        return 'bg-yellow-100 border-yellow-500 text-yellow-800';
      case 'not_started':
        return 'bg-gray-100 border-gray-500 text-gray-800';
      default:
        return 'bg-purple-100 border-purple-500 text-purple-800';
    }
  };

  const getStatusLabel = (status: string) => {
    const labels: { [key: string]: string } = {
      picked_up: 'Picked Up',
      on_way: 'On the Way',
      waiting: 'Waiting for Pickup',
      not_started: 'Not Started',
      delayed: 'Delayed'
    };
    return labels[status] || status;
  };

  return (
    <div className="space-y-6">
      {/* Status Card */}
      <div className={`rounded-lg border-2 p-6 ${getStatusColor(child.transport_status)}`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold">{child.student_name}</h2>
          <div className="flex items-center space-x-2">
            {child.transport_status === 'picked_up' ? (
              <CheckCircle size={32} />
            ) : (
              <AlertCircle size={32} />
            )}
          </div>
        </div>
        <p className="text-lg font-semibold">{getStatusLabel(child.transport_status)}</p>
        <p className="text-sm opacity-75 mt-2">Route: {child.route_name}</p>
      </div>

      {/* Driver Information */}
      {child.driver_name && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Driver Information</h3>
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-full bg-indigo-200 flex items-center justify-center">
                <span className="text-lg font-bold text-indigo-600">
                  {child.driver_name?.charAt(0)}
                </span>
              </div>
              <div>
                <p className="font-semibold text-gray-800">{child.driver_name}</p>
                <p className="text-sm text-gray-600">Vehicle: {child.vehicle_plate}</p>
              </div>
            </div>

            {child.driver_phone && (
              <button
                onClick={() => window.location.href = `tel:${child.driver_phone}`}
                className="w-full flex items-center justify-center space-x-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-semibold transition mt-3"
              >
                <Phone size={18} />
                <span>Call Driver</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Location & Timing */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h3 className="text-lg font-bold text-gray-800 mb-4">Route Details</h3>
        <div className="space-y-4">
          <div className="flex items-start space-x-3">
            <MapPin className="text-blue-600 flex-shrink-0 mt-1" size={20} />
            <div>
              <p className="text-sm text-gray-600">Pickup Location</p>
              <p className="font-semibold text-gray-800">{child.pickup_location || 'Loading...'}</p>
            </div>
          </div>

          <div className="flex items-start space-x-3">
            <MapPin className="text-red-600 flex-shrink-0 mt-1" size={20} />
            <div>
              <p className="text-sm text-gray-600">Dropoff Location</p>
              <p className="font-semibold text-gray-800">{child.dropoff_location || 'Loading...'}</p>
            </div>
          </div>

          {child.estimated_arrival && (
            <div className="flex items-start space-x-3">
              <Clock className="text-yellow-600 flex-shrink-0 mt-1" size={20} />
              <div>
                <p className="text-sm text-gray-600">Estimated Arrival</p>
                <p className="font-semibold text-gray-800">{child.estimated_arrival}</p>
              </div>
            </div>
          )}

          {child.current_latitude && child.current_longitude && (
            <div className="flex items-start space-x-3">
              <Navigation className="text-purple-600 flex-shrink-0 mt-1" size={20} />
              <div>
                <p className="text-sm text-gray-600">Current Location</p>
                <p className="font-mono text-xs text-gray-800">
                  {child.current_latitude.toFixed(6)}, {child.current_longitude.toFixed(6)}
                </p>
                <a
                  href={`https://maps.google.com/?q=${child.current_latitude},${child.current_longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-800 text-sm font-semibold mt-1 inline-block"
                >
                  View on Maps →
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Safety Tips */}
      <div className="bg-blue-50 border-l-4 border-blue-600 rounded-lg p-6">
        <h3 className="font-bold text-blue-900 mb-2">Safety Reminder</h3>
        <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
          <li>Your child should only board the assigned vehicle</li>
          <li>Verify the driver's identity if unfamiliar</li>
          <li>Contact the school immediately if something seems off</li>
        </ul>
      </div>
    </div>
  );
}
