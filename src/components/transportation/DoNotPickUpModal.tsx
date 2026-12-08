import { toast } from "sonner";
import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';

interface Child {
  student_id: number;
  student_name: string;
}

interface DoNotPickUpModalProps {
  child: Child | null;
  onClose: () => void;
  onSubmit: (childId: number, reason: string, recurring: boolean) => void;
}

export default function DoNotPickUpModal({ child, onClose, onSubmit }: DoNotPickUpModalProps) {
  const [reason, setReason] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!reason.trim()) {
      toast('Please provide a reason for not picking up');
      return;
    }

    if (child) {
      setSubmitting(true);
      await onSubmit(child.student_id, reason, recurring);
      setSubmitting(false);
    }
  };

  if (!child) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-bold text-gray-800">Do Not Pick Up</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Student Info */}
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
            <p className="text-sm text-gray-600">Student</p>
            <p className="text-lg font-semibold text-gray-800">{child.student_name}</p>
          </div>

          {/* Warning */}
          <div className="bg-yellow-50 border-l-4 border-yellow-600 p-4 flex items-start space-x-3">
            <AlertCircle size={20} className="text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-yellow-700">
              <p className="font-semibold mb-1">Important:</p>
              <p>The driver will be notified immediately. Your child will not be picked up today.</p>
            </div>
          </div>

          {/* Reason Input */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Reason for Not Picking Up *
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Child is sick, appointment, school event..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
              rows={4}
            />
          </div>

          {/* Recurring Checkbox */}
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="recurring"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
              className="w-4 h-4 accent-purple-600 cursor-pointer"
            />
            <label htmlFor="recurring" className="text-sm text-gray-700 cursor-pointer">
              This is recurring (same days every week)
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-3 pt-4 border-t">
            <button
              onClick={onClose}
              disabled={submitting}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 py-2 rounded-lg font-semibold transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitting || !reason.trim()}
              className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white py-2 rounded-lg font-semibold transition"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
