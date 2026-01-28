import React from 'react';
import { Clock, MapPin, Users, AlertCircle } from 'lucide-react';

interface ScheduleProps {
  schedule: {
    id: number;
    route_name: string;
    start_time: string;
    end_time: string;
    status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
    students_count?: number;
    distance_km?: number;
  };
  active: boolean;
  onClick: () => void;
}

export default function DriverScheduleCard({ schedule, active, onClick }: ScheduleProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in_progress':
        return 'bg-green-100 border-green-500 text-green-800';
      case 'completed':
        return 'bg-blue-100 border-blue-500 text-blue-800';
      case 'cancelled':
        return 'bg-red-100 border-red-500 text-red-800';
      default:
        return 'bg-gray-100 border-gray-500 text-gray-800';
    }
  };

  const getStatusLabel = (status: string) => {
    return status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ');
  };

  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-lg border-2 cursor-pointer transition transform hover:scale-102 ${
        active
          ? 'bg-blue-50 border-blue-600 shadow-lg'
          : 'bg-white border-gray-200 shadow hover:shadow-md'
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="font-bold text-lg text-gray-800">{schedule.route_name}</h3>
          <p className="text-sm text-gray-600 mt-1">Route ID: {schedule.id}</p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(schedule.status)}`}>
          {getStatusLabel(schedule.status)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="flex items-center space-x-2">
          <Clock size={18} className="text-indigo-600" />
          <div>
            <p className="text-xs text-gray-500">Time</p>
            <p className="font-semibold text-sm">
              {new Date(`2024-01-01 ${schedule.start_time}`).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
              -
              {new Date(`2024-01-01 ${schedule.end_time}`).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Users size={18} className="text-green-600" />
          <div>
            <p className="text-xs text-gray-500">Students</p>
            <p className="font-semibold text-sm">{schedule.students_count || 0}</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <MapPin size={18} className="text-red-600" />
          <div>
            <p className="text-xs text-gray-500">Distance</p>
            <p className="font-semibold text-sm">{schedule.distance_km || 0} km</p>
          </div>
        </div>
      </div>

      {active && (
        <div className="mt-3 pt-3 border-t border-blue-200">
          <p className="text-xs text-blue-600 font-semibold">✓ Active Route</p>
        </div>
      )}
    </div>
  );
}
