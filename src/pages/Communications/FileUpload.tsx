import React, { useState, useRef, useEffect } from 'react';
import { Upload, File, Trash2, Download, Check, AlertCircle, Loader, FolderOpen, Folder } from 'lucide-react';
import { API_BASE_URL } from '../../config/constants';

/**
 * Hierarchical File Upload Component
 * 
 * Directory Structure:
 * uploads/
 *   └── school_group/
 *       └── school_id/
 *           ├── school_documents/
 *           ├── students/
 *           │   └── student_id/
 *           │       ├── reports/
 *           │       ├── assignments/
 *           │       └── portfolio/
 *           ├── teachers/
 *           │   └── teacher_id/
 *           │       ├── resources/
 *           │       ├── assignments/
 *           │       └── exams/
 *           ├── classes/
 *           │   └── class_id/
 *           │       ├── assignments/
 *           │       ├── exams/
 *           │       └── resources/
 *           └── [other categories...]
 */

interface UploadedFile {
  id: number;
  file_name: string;
  file_category: string;
  entity_type: string;
  file_size: number;
  mime_type: string;
  created_at: string;
  url: string;
  verified_by?: string | null;
}

interface UploadProgress {
  filename: string;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
}

const FILE_CATEGORIES = [
  { value: 'profile', label: 'Profile Pictures' },
  { value: 'assignment', label: 'Assignments' },
  { value: 'exam', label: 'Exam Papers' },
  { value: 'report', label: 'Reports' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'resource', label: 'Resources' },
  { value: 'submission', label: 'Submissions' },
  { value: 'document', label: 'Documents' }
];

const ENTITY_TYPES = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'parent', label: 'Parent' },
  { value: 'staff', label: 'Staff' },
  { value: 'class', label: 'Class' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'school', label: 'School' }
];

const ACCESS_LEVELS = [
  { value: 'private', label: 'Private (Only Me)' },
  { value: 'school', label: 'School Wide' },
  { value: 'class', label: 'Class Only' },
  { value: 'group', label: 'Group' },
  { value: 'public', label: 'Public' }
];

export default function FileUpload() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [showModal, setShowModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Form state
  const [entityType, setEntityType] = useState('student');
  const [entityId, setEntityId] = useState('');
  const [fileCategory, setFileCategory] = useState('document');
  const [accessLevel, setAccessLevel] = useState('private');
  const [showStructure, setShowStructure] = useState(false);

  // Load user's uploaded files
  useEffect(() => {
    loadUserFiles();
  }, []);

  const loadUserFiles = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/uploads/user`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      if (response.ok) {
        const data = await response.json();
        setUploadedFiles(data.data || []);
      }
    } catch (error) {
      console.error('Failed to load files:', error);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    setSelectedFiles(droppedFiles);
    setShowModal(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setSelectedFiles(files);
      setShowModal(true);
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || !entityId) {
      alert('Please select files and provide entity ID');
      return;
    }

    setUploading(true);
    const newProgress: UploadProgress[] = selectedFiles.map(f => ({
      filename: f.name,
      progress: 0,
      status: 'uploading'
    }));
    setUploadProgress(newProgress);

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      const formData = new FormData();
      formData.append('file', file);
      formData.append('entity_type', entityType);
      formData.append('entity_id', entityId);
      formData.append('file_category', fileCategory);
      formData.append('access_level', accessLevel);

      try {
        const response = await fetch(`${API_BASE_URL}/uploads/file`, {
          method: 'POST',
          body: formData,
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });

        if (response.ok) {
          const result = await response.json();
          updateProgress(i, 100, 'completed');
          setUploadedFiles(prev => [...prev, result.data]);
        } else {
          updateProgress(i, 0, 'error');
        }
      } catch (error) {
        console.error('Upload failed:', error);
        updateProgress(i, 0, 'error');
      }
    }

    setTimeout(() => {
      setUploading(false);
      setSelectedFiles([]);
      setShowModal(false);
      setUploadProgress([]);
    }, 2000);
  };

  const updateProgress = (index: number, progress: number, status: 'uploading' | 'completed' | 'error') => {
    setUploadProgress(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], progress, status };
      return updated;
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const deleteFile = async (fileId: number) => {
    if (!confirm('Are you sure you want to delete this file?')) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/uploads/${fileId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      
      if (response.ok) {
        setUploadedFiles(prev => prev.filter(f => f.id !== fileId));
      }
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">File Upload Center</h1>
          <p className="text-gray-600 mt-1">Manage files organized by entity type and category</p>
        </div>
        <button
          onClick={() => setShowStructure(!showStructure)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition"
        >
          <FolderOpen size={18} />
          {showStructure ? 'Hide' : 'Show'} Structure
        </button>
      </div>

      {/* Directory Structure */}
      {showStructure && (
        <div className="bg-gray-50 rounded-xl p-6 border border-gray-200">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Folder size={20} className="text-blue-600" />
            Upload Directory Structure
          </h3>
          <div className="bg-white rounded-lg p-4 font-mono text-sm text-gray-700 overflow-x-auto">
            <pre>{`uploads/
├── school_group_1/
│   ├── school_documents/
│   ├── students/
│   │   ├── student_1/
│   │   │   ├── reports/
│   │   │   ├── assignments/
│   │   │   └── portfolio/
│   │   └── student_2/
│   ├── teachers/
│   │   └── teacher_1/
│   │       ├── resources/
│   │       ├── assignments/
│   │       └── exams/
│   ├── classes/
│   │   ├── class_1/
│   │   │   ├── assignments/
│   │   │   ├── exams/
│   │   │   └── resources/
│   └── assignments/
│       └── assignment_1/
│           └── submissions/`}</pre>
          </div>
        </div>
      )}

      {/* Upload Zone */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Area */}
        <div className="lg:col-span-2">
          <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition ${
              dragActive
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-300 bg-gray-50 hover:border-gray-400'
            }`}
          >
            <Upload className={`w-16 h-16 mx-auto mb-4 ${dragActive ? 'text-blue-600' : 'text-gray-400'}`} />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Drop files here or click to upload</h3>
            <p className="text-gray-600 mb-4">Supports: Images, PDFs, Documents, Videos</p>
            <p className="text-sm text-gray-500 mb-6">Maximum file size: 50 MB</p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
            >
              Select Files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.mp4,.mpeg,.mp3,.wav"
            />
          </div>

          {/* Selected Files */}
          {selectedFiles.length > 0 && (
            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-4">
              <h4 className="font-semibold text-gray-900 mb-3">Selected Files ({selectedFiles.length})</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedFiles.map((file, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-white p-3 rounded-lg">
                    <div className="flex items-center gap-3">
                      <File size={18} className="text-blue-600" />
                      <span className="text-sm font-medium text-gray-700">{file.name}</span>
                    </div>
                    <span className="text-xs text-gray-500">{formatFileSize(file.size)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upload Progress */}
          {uploadProgress.length > 0 && (
            <div className="mt-6 space-y-3">
              {uploadProgress.map((item, idx) => (
                <div key={idx} className="bg-white rounded-lg p-4 border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">{item.filename}</span>
                    {item.status === 'uploading' && <Loader size={16} className="animate-spin text-blue-600" />}
                    {item.status === 'completed' && <Check size={16} className="text-green-600" />}
                    {item.status === 'error' && <AlertCircle size={16} className="text-red-600" />}
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition ${
                        item.status === 'completed' ? 'bg-green-500' :
                        item.status === 'error' ? 'bg-red-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upload Configuration */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 h-fit sticky top-6">
          <h3 className="font-semibold text-gray-900 mb-4">Upload Configuration</h3>
          
          <div className="space-y-4">
            {/* Entity Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Entity Type</label>
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {ENTITY_TYPES.map(type => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </div>

            {/* Entity ID */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Entity ID</label>
              <input
                type="text"
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                placeholder="e.g., 123"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* File Category */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
              <select
                value={fileCategory}
                onChange={(e) => setFileCategory(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {FILE_CATEGORIES.map(cat => (
                  <option key={cat.value} value={cat.value}>{cat.label}</option>
                ))}
              </select>
            </div>

            {/* Access Level */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Access Level</label>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {ACCESS_LEVELS.map(level => (
                  <option key={level.value} value={level.value}>{level.label}</option>
                ))}
              </select>
            </div>

            {/* Upload Button */}
            <button
              onClick={handleUpload}
              disabled={selectedFiles.length === 0 || uploading || !entityId}
              className="w-full py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition font-medium"
            >
              {uploading ? 'Uploading...' : 'Upload Files'}
            </button>
          </div>
        </div>
      </div>

      {/* Uploaded Files List */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-4">Your Uploaded Files</h2>
        {uploadedFiles.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-xl border border-gray-200">
            <File size={48} className="mx-auto text-gray-400 mb-3" />
            <p className="text-gray-600">No files uploaded yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {uploadedFiles.map(file => (
              <div key={file.id} className="bg-white rounded-lg border border-gray-200 p-4 flex items-center justify-between hover:shadow-md transition">
                <div className="flex items-center gap-4 flex-1">
                  <File size={24} className="text-blue-600" />
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900">{file.file_name}</h4>
                    <div className="flex gap-4 text-xs text-gray-600 mt-1">
                      <span>{FILE_CATEGORIES.find(c => c.value === file.file_category)?.label}</span>
                      <span>{ENTITY_TYPES.find(e => e.value === file.entity_type)?.label}</span>
                      <span>{formatFileSize(file.file_size)}</span>
                      <span>{new Date(file.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {file.verified_by && (
                    <div className="flex items-center gap-1 px-3 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium">
                      <Check size={14} />
                      Verified
                    </div>
                  )}
                  <a
                    href={file.url}
                    download
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                    title="Download"
                  >
                    <Download size={20} />
                  </a>
                  <button
                    onClick={() => deleteFile(file.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                    title="Delete"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
