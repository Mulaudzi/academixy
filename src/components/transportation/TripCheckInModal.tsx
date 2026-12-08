import { toast } from "sonner";
import React, { useState, useRef } from 'react';
import { X, Camera, AlertCircle } from 'lucide-react';

interface Student {
  id: number;
  name: string;
  priority_order?: number;
}

interface TripCheckInModalProps {
  students: Student[];
  gpsLocation?: {
    latitude: number;
    longitude: number;
    accuracy: number;
  };
  onClose: () => void;
  onSubmit: (studentId: number, event: {photo?: string; notes?: string; timestamp?: string; gpsLocation?: {latitude: number; longitude: number; accuracy: number}}) => void;
}

export default function TripCheckInModal({
  students,
  gpsLocation,
  onClose,
  onSubmit
}: TripCheckInModalProps) {
  const [selectedStudent, setSelectedStudent] = useState<number | null>(
    students[0]?.id || null
  );
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setShowCamera(true);
      }
    } catch (error) {
      console.error('Camera access denied:', error);
      toast('Unable to access camera. Please check permissions.');
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);

        const imageData = canvasRef.current.toDataURL('image/jpeg');
        setPhotoData(imageData);

        // Stop camera stream
        const stream = videoRef.current.srcObject as MediaStream;
        stream?.getTracks().forEach(track => track.stop());
        setShowCamera(false);
      }
    }
  };

  const handleSubmit = () => {
    if (selectedStudent) {
      onSubmit(selectedStudent, {
        photo: photoData,
        notes
      });
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full max-h-96 overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-white">
          <h2 className="text-xl font-bold text-gray-800">Check In Student</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 transition"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Student Selection */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Select Student *
            </label>
            <select
              value={selectedStudent || ''}
              onChange={(e) => setSelectedStudent(Number(e.target.value))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            >
              <option value="">Choose a student...</option>
              {students.map(student => (
                <option key={student.id} value={student.id}>
                  {student.name} (Priority: {student.priority_order || '-'})
                </option>
              ))}
            </select>
          </div>

          {/* GPS Status */}
          {gpsLocation && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-xs text-gray-600 mb-1">GPS Location Captured</p>
              <p className="text-xs font-mono text-green-700">
                {gpsLocation.latitude.toFixed(6)}, {gpsLocation.longitude.toFixed(6)}
              </p>
              <p className="text-xs text-gray-600 mt-1">
                Accuracy: ±{gpsLocation.accuracy.toFixed(0)}m
              </p>
            </div>
          )}

          {/* Camera/Photo Section */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Photo Verification (Optional)
            </label>

            {!showCamera && !photoData && (
              <button
                onClick={startCamera}
                className="w-full flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-semibold transition"
              >
                <Camera size={20} />
                <span>Take Photo</span>
              </button>
            )}

            {showCamera && (
              <div className="space-y-3">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full rounded-lg bg-black"
                />
                <canvas ref={canvasRef} className="hidden" />
                <button
                  onClick={capturePhoto}
                  className="w-full bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg font-semibold transition"
                >
                  Capture Photo
                </button>
              </div>
            )}

            {photoData && (
              <div className="space-y-2">
                <img
                  src={photoData}
                  alt="Captured"
                  className="w-full rounded-lg"
                />
                <button
                  onClick={() => {
                    setPhotoData(null);
                    startCamera();
                  }}
                  className="w-full bg-gray-600 hover:bg-gray-700 text-white py-2 rounded-lg font-semibold text-sm transition"
                >
                  Retake Photo
                </button>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any observations or special notes..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
              rows={3}
            />
          </div>

          {/* Warning */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start space-x-2">
            <AlertCircle size={18} className="text-yellow-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-yellow-700">
              Ensure you've verified the student's identity before checking in. GPS location and photo are used for audit trail.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-3 pt-4 border-t">
            <button
              onClick={onClose}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 py-2 rounded-lg font-semibold transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!selectedStudent}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white py-2 rounded-lg font-semibold transition"
            >
              Check In
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
