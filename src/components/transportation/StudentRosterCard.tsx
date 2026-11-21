import React, { useState } from 'react';
import { User, Check, X, AlertCircle } from 'lucide-react';

interface Student {
  id: number;
  name: string;
  pickup_location_id: number;
  special_instructions?: string;
  allergy_information?: string;
  photo_file_path?: string;
  picked_up?: boolean;
  picked_up_time?: Date;
  priority_order?: number;
}

interface StudentRosterCardProps {
  students: Student[];
  onCheckIn?: (studentId: number, event: {photo?: string; notes?: string; timestamp?: string; gpsLocation?: {latitude: number; longitude: number; accuracy: number}}) => void;
}

export default function StudentRosterCard({ students, onCheckIn }: StudentRosterCardProps) {
  const [expandedStudent, setExpandedStudent] = useState<number | null>(null);

  const pickedUpCount = students.filter(s => s.picked_up).length;
  const pendingCount = students.length - pickedUpCount;

  const sortedStudents = [...students].sort((a, b) => {
    // Picked up students go to the bottom
    if (a.picked_up && !b.picked_up) return 1;
    if (!a.picked_up && b.picked_up) return -1;
    // Sort by priority
    return (a.priority_order || 999) - (b.priority_order || 999);
  });

  return (
    <div className="bg-white rounded-lg shadow-lg p-4 space-y-3 max-h-96 overflow-y-auto">
      {/* Header Stats */}
      <div className="grid grid-cols-2 gap-2 mb-4 pb-3 border-b">
        <div className="bg-red-50 rounded p-2">
          <p className="text-xs text-gray-600">Pending</p>
          <p className="text-2xl font-bold text-red-600">{pendingCount}</p>
        </div>
        <div className="bg-green-50 rounded p-2">
          <p className="text-xs text-gray-600">Picked Up</p>
          <p className="text-2xl font-bold text-green-600">{pickedUpCount}</p>
        </div>
      </div>

      {/* Student List */}
      {sortedStudents.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <User className="mx-auto mb-2 opacity-50" size={32} />
          <p>No students assigned</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sortedStudents.map((student) => (
            <div key={student.id}>
              <div
                onClick={() =>
                  setExpandedStudent(
                    expandedStudent === student.id ? null : student.id
                  )
                }
                className={`p-3 rounded-lg border-2 cursor-pointer transition ${
                  student.picked_up
                    ? 'bg-green-50 border-green-300'
                    : 'bg-white border-gray-300 hover:border-indigo-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    {student.photo_file_path ? (
                      <img
                        src={student.photo_file_path}
                        alt={student.name}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-indigo-200 flex items-center justify-center">
                        <User size={16} className="text-indigo-600" />
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="font-semibold text-sm text-gray-800">
                        {student.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        Priority: {student.priority_order || '-'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    {student.picked_up ? (
                      <div className="flex items-center space-x-1 text-green-600">
                        <Check size={18} className="font-bold" />
                        <span className="text-xs font-semibold">Picked Up</span>
                      </div>
                    ) : (
                      <div className="flex items-center space-x-1 text-red-600">
                        <AlertCircle size={18} />
                        <span className="text-xs font-semibold">Pending</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedStudent === student.id && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 mt-1 space-y-2 text-sm">
                  {student.special_instructions && (
                    <div>
                      <p className="font-semibold text-indigo-900">Special Instructions:</p>
                      <p className="text-indigo-800">{student.special_instructions}</p>
                    </div>
                  )}

                  {student.allergy_information && (
                    <div>
                      <p className="font-semibold text-red-900">Allergies:</p>
                      <p className="text-red-800">{student.allergy_information}</p>
                    </div>
                  )}

                  {!student.picked_up && (
                    <button
                      onClick={() => onCheckIn?.(student.id, {})}
                      className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded font-semibold text-xs transition"
                    >
                      Mark Picked Up
                    </button>
                  )}

                  {student.picked_up && student.picked_up_time && (
                    <p className="text-xs text-gray-600 italic">
                      Picked up at {new Date(student.picked_up_time).toLocaleTimeString()}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
