import React from 'react';
import { TrendingUp, Award, AlertTriangle, Users } from 'lucide-react';

interface Metrics {
  total_trips: number;
  on_time_trips: number;
  late_trips: number;
  on_time_percentage: number;
  overall_rating: number;
  complaints_count: number;
  compliments_count: number;
  accidents_count?: number;
  safety_violations_count?: number;
}

interface PerformanceMetricsProps {
  metrics: Metrics;
}

export default function PerformanceMetrics({ metrics }: PerformanceMetricsProps) {
  const getRatingColor = (rating: number) => {
    if (rating >= 4.5) return 'text-green-600';
    if (rating >= 4) return 'text-blue-600';
    if (rating >= 3) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getRatingBg = (rating: number) => {
    if (rating >= 4.5) return 'bg-green-100';
    if (rating >= 4) return 'bg-blue-100';
    if (rating >= 3) return 'bg-yellow-100';
    return 'bg-red-100';
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-4 space-y-4">
      <h3 className="text-lg font-bold text-gray-800">Performance Metrics</h3>

      {/* Overall Rating */}
      <div className={`${getRatingBg(metrics.overall_rating)} rounded-lg p-4`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-600">Overall Rating</p>
            <p className={`text-3xl font-bold ${getRatingColor(metrics.overall_rating)}`}>
              {metrics.overall_rating.toFixed(1)}
            </p>
          </div>
          <Award className={getRatingColor(metrics.overall_rating)} size={40} />
        </div>
        <p className="text-xs text-gray-700 mt-2">
          Based on {metrics.total_trips} trips
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* On-Time Performance */}
        <div className="bg-blue-50 rounded-lg p-3">
          <p className="text-xs text-gray-600">On-Time Rate</p>
          <p className="text-2xl font-bold text-blue-600">
            {metrics.on_time_percentage.toFixed(0)}%
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {metrics.on_time_trips}/{metrics.total_trips} trips
          </p>
        </div>

        {/* Total Trips */}
        <div className="bg-indigo-50 rounded-lg p-3">
          <p className="text-xs text-gray-600">Total Trips</p>
          <p className="text-2xl font-bold text-indigo-600">
            {metrics.total_trips}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Late: {metrics.late_trips}
          </p>
        </div>

        {/* Compliments */}
        <div className="bg-green-50 rounded-lg p-3">
          <p className="text-xs text-gray-600">Compliments</p>
          <p className="text-2xl font-bold text-green-600">
            {metrics.compliments_count}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Complaints: {metrics.complaints_count}
          </p>
        </div>

        {/* Safety */}
        <div className="bg-red-50 rounded-lg p-3">
          <p className="text-xs text-gray-600">Safety</p>
          <p className="text-2xl font-bold text-red-600">
            {(metrics.accidents_count || 0) + (metrics.safety_violations_count || 0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Issues this year
          </p>
        </div>
      </div>

      {/* Status Indicator */}
      <div className="pt-3 border-t">
        {metrics.overall_rating >= 4.5 ? (
          <div className="flex items-center space-x-2 text-green-700 text-xs font-semibold">
            <div className="w-2 h-2 bg-green-600 rounded-full"></div>
            <span>Excellent Performance</span>
          </div>
        ) : metrics.overall_rating >= 4 ? (
          <div className="flex items-center space-x-2 text-blue-700 text-xs font-semibold">
            <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
            <span>Good Performance</span>
          </div>
        ) : metrics.overall_rating >= 3 ? (
          <div className="flex items-center space-x-2 text-yellow-700 text-xs font-semibold">
            <div className="w-2 h-2 bg-yellow-600 rounded-full"></div>
            <span>Satisfactory Performance</span>
          </div>
        ) : (
          <div className="flex items-center space-x-2 text-red-700 text-xs font-semibold">
            <div className="w-2 h-2 bg-red-600 rounded-full"></div>
            <span>Needs Improvement</span>
          </div>
        )}
      </div>
    </div>
  );
}
