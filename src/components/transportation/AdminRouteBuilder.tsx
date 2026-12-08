import { useConfirmAction } from "@/components/ui/confirm-action";
interface TransportRoute { id: number; route_name: string; route_type: string; start_time: string; end_time: string; total_distance_km: number; }
import React, { useState } from 'react';
import { Plus, Edit, Trash2, MapPin } from 'lucide-react';

export default function AdminRouteBuilder() {
  const confirmAction = useConfirmAction();
  const [routes, setRoutes] = useState<TransportRoute[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    route_name: '',
    start_location_id: '',
    end_location_id: '',
    start_time: '',
    end_time: '',
    route_type: 'morning'
  });

  const handleAddRoute = async () => {
    try {
      const schoolId = localStorage.getItem('school_id') || 1;
      const response = await fetch('/api/transportation/routes/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          school_id: schoolId
        })
      });

      if (response.ok) {
        const result = await response.json();
        setRoutes([...routes, result.data]);
        setFormData({
          route_name: '',
          start_location_id: '',
          end_location_id: '',
          start_time: '',
          end_time: '',
          route_type: 'morning'
        });
        setShowForm(false);
      }
    } catch (err) {
      console.error('Error creating route:', err);
    }
  };

  const handleDeleteRoute = async (routeId: number) => {
    if (await confirmAction({ title: 'Delete transport route?', description: 'This removes the route from the transport schedule.', action: 'Delete route', destructive: true })) {
      try {
        const response = await fetch(`/api/transportation/routes/${routeId}`, {
          method: 'DELETE'
        });

        if (response.ok) {
          setRoutes(routes.filter(r => r.id !== routeId));
        }
      } catch (err) {
        console.error('Error deleting route:', err);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-2xl font-bold text-gray-800">Route Management</h3>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold transition"
        >
          <Plus size={20} />
          <span>New Route</span>
        </button>
      </div>

      {showForm && (
        <div className="bg-gray-50 border border-gray-300 rounded-lg p-6 space-y-4">
          <input
            type="text"
            placeholder="Route Name"
            value={formData.route_name}
            onChange={(e) => setFormData({ ...formData, route_name: e.target.value })}
            className="w-full border border-gray-300 rounded px-3 py-2"
          />
          <select
            value={formData.route_type}
            onChange={(e) => setFormData({ ...formData, route_type: e.target.value })}
            className="w-full border border-gray-300 rounded px-3 py-2"
          >
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
            <option value="both">Both</option>
          </select>
          <input
            type="time"
            value={formData.start_time}
            onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
            className="w-full border border-gray-300 rounded px-3 py-2"
          />
          <input
            type="time"
            value={formData.end_time}
            onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
            className="w-full border border-gray-300 rounded px-3 py-2"
          />
          <div className="flex space-x-2">
            <button
              onClick={handleAddRoute}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded font-semibold transition"
            >
              Create Route
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="flex-1 bg-gray-400 hover:bg-gray-500 text-white px-4 py-2 rounded font-semibold transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Routes List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {routes.length === 0 ? (
          <p className="text-gray-600 py-8">No routes created yet</p>
        ) : (
          routes.map(route => (
            <div key={route.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h4 className="font-bold text-gray-800">{route.route_name}</h4>
                  <p className="text-sm text-gray-600">Type: {route.route_type}</p>
                </div>
                <div className="flex space-x-2">
                  <button className="text-blue-600 hover:text-blue-800 transition">
                    <Edit size={18} />
                  </button>
                  <button
                    onClick={() => handleDeleteRoute(route.id)}
                    className="text-red-600 hover:text-red-800 transition"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
              <div className="text-xs text-gray-600 space-y-1">
                <p>Time: {route.start_time} - {route.end_time}</p>
                <p>Distance: {route.total_distance_km || 'N/A'} km</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
