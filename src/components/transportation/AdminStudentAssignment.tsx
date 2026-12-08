import { toast } from "sonner";
interface AssignedStudent { id: number; name: string; email: string; class: string; }
import React, { useState, useEffect } from 'react';
import { Users, Check, AlertCircle } from 'lucide-react';

export default function AdminStudentAssignment() {
  const [students, setStudents] = useState<AssignedStudent[]>([]);
  const [routes, setRoutes] = useState<{ id: number; route_name: string; start_time: string; end_time: string }[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<number[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const schoolId = localStorage.getItem('school_id') || 1;
      const [studentRes, routeRes] = await Promise.all([
        fetch(`/api/transportation/students?school_id=${schoolId}`),
        fetch(`/api/transportation/routes?school_id=${schoolId}`)
      ]);

      if (studentRes.ok) {
        const sData = await studentRes.json();
        setStudents(sData.data || []);
      }

      if (routeRes.ok) {
        const rData = await routeRes.json();
        setRoutes(rData.data || []);
      }
    } catch (err) {
      console.error('Error fetching data:', err);
    }
  };

  const handleSelectStudent = (studentId: number) => {
    setSelectedStudents(prev =>
      prev.includes(studentId)
        ? prev.filter(id => id !== studentId)
        : [...prev, studentId]
      );
  };

  const handleBulkAssign = async () => {
    if (!selectedRoute || selectedStudents.length === 0) {
      toast('Please select a route and at least one student');
      return;
    }

    setLoading(true);
    try {
      const schoolId = localStorage.getItem('school_id') || 1;
      const response = await fetch('/api/transportation/bulk-assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          route_id: selectedRoute,
          student_ids: selectedStudents,
          school_id: schoolId
        })
      });

      if (response.ok) {
        toast('Students assigned successfully!');
        setSelectedStudents([]);
        fetchData();
      } else {
        toast('Error assigning students');
      }
    } catch (err) {
      console.error('Error:', err);
      toast('Failed to assign students');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-2 mb-6">
        <Users size={24} className="text-indigo-600" />
        <h3 className="text-2xl font-bold text-gray-800">Bulk Student Assignment</h3>
      </div>

      {/* Route Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <label className="block text-sm font-semibold text-gray-700 mb-2">
          Select Route
        </label>
        <select
          value={selectedRoute}
          onChange={(e) => setSelectedRoute(e.target.value)}
          className="w-full border border-gray-300 rounded px-4 py-2 text-gray-700"
        >
          <option value="">Choose a route...</option>
          {routes.map(route => (
            <option key={route.id} value={route.id}>
              {route.route_name} - {route.start_time} to {route.end_time}
            </option>
          ))}
        </select>
      </div>

      {/* Student Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <label className="block text-sm font-semibold text-gray-700">
            Select Students ({selectedStudents.length})
          </label>
          <button
            onClick={() => setSelectedStudents(students.map(s => s.id))}
            className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
          >
            Select All
          </button>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto">
          {students.length === 0 ? (
            <p className="text-gray-600 py-4">No students available</p>
          ) : (
            students.map(student => (
              <div
                key={student.id}
                className="flex items-center p-3 border border-gray-200 rounded hover:bg-gray-50 cursor-pointer"
                onClick={() => handleSelectStudent(student.id)}
              >
                <input
                  type="checkbox"
                  checked={selectedStudents.includes(student.id)}
                  onChange={() => handleSelectStudent(student.id)}
                  className="w-4 h-4 text-indigo-600 rounded"
                />
                <div className="ml-4 flex-1">
                  <p className="font-semibold text-gray-800">{student.name}</p>
                  <p className="text-xs text-gray-600">{student.email}</p>
                </div>
                <span className="text-xs bg-gray-200 px-2 py-1 rounded">
                  {student.class || 'N/A'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        {selectedStudents.length > 0 && selectedRoute && (
          <div className="flex items-start space-x-2 mb-4 p-3 bg-blue-50 border border-blue-200 rounded">
            <AlertCircle size={20} className="text-blue-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-blue-700">
              You are about to assign {selectedStudents.length} student{selectedStudents.length !== 1 ? 's' : ''} to this route
            </p>
          </div>
        )}

        <button
          onClick={handleBulkAssign}
          disabled={!selectedRoute || selectedStudents.length === 0 || loading}
          className={`w-full flex items-center justify-center space-x-2 px-6 py-3 rounded-lg font-semibold transition ${
            !selectedRoute || selectedStudents.length === 0 || loading
              ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
              : 'bg-green-600 hover:bg-green-700 text-white'
          }`}
        >
          <Check size={20} />
          <span>{loading ? 'Assigning...' : 'Assign to Route'}</span>
        </button>
      </div>
    </div>
  );
}
