import { useState, useRef } from "react";
import { Upload, X, File, FileText, Image, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface UploadedDocument {
  id?: string;
  name: string;
  type: string;
  size: number;
  url?: string;
  uploadedAt?: string;
  file?: File;
}

interface DocumentUploadProps {
  documentType: string;
  onUpload: (file: File) => Promise<void>;
  onDelete?: (documentId: string) => Promise<void>;
  currentDocument?: UploadedDocument;
  isOptional?: boolean;
  acceptedTypes?: string[];
  maxSize?: number; // in bytes
  isLoading?: boolean;
}

const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".txt",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const DocumentUpload = ({
  documentType,
  onUpload,
  onDelete,
  currentDocument,
  isOptional = true,
  acceptedTypes = ALLOWED_EXTENSIONS,
  maxSize = MAX_FILE_SIZE,
  isLoading = false,
}: DocumentUploadProps) => {
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const getFileIcon = (fileName: string) => {
    const ext = fileName.toLowerCase().split(".").pop();
    if (["jpg", "jpeg", "png", "gif"].includes(ext || "")) {
      return <Image className="w-4 h-4" />;
    }
    return <FileText className="w-4 h-4" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  };

  const validateFile = (file: File): string | null => {
    // Check file extension
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!acceptedTypes.includes(ext)) {
      return `File type not allowed. Allowed types: ${acceptedTypes.join(", ")}`;
    }

    // Check file size
    if (file.size > maxSize) {
      return `File size too large. Maximum size: ${formatFileSize(maxSize)}`;
    }

    return null;
  };

  const handleFile = async (file: File) => {
    const error = validateFile(file);
    if (error) {
      toast.error(error);
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    try {
      // Simulate progress
      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => Math.min(prev + 10, 90));
      }, 100);

      await onUpload(file);

      clearInterval(progressInterval);
      setUploadProgress(100);
      toast.success("Document uploaded successfully");

      setTimeout(() => {
        setUploadProgress(0);
      }, 500);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to upload document"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = e.dataTransfer.files;
    if (files && files[0]) {
      handleFile(files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleDelete = async () => {
    if (!currentDocument?.id) return;

    try {
      if (onDelete) {
        await onDelete(currentDocument.id);
        toast.success("Document deleted successfully");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete document"
      );
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            {documentType}
            {isOptional && (
              <Badge variant="outline" className="text-xs">
                Optional
              </Badge>
            )}
          </CardTitle>
          {currentDocument && <CheckCircle className="w-5 h-5 text-green-500" />}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Current Document Display */}
        {currentDocument && (
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
            <div className="flex items-center gap-3">
              {getFileIcon(currentDocument.name)}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {currentDocument.name}
                </p>
                <p className="text-xs text-gray-500">
                  {formatFileSize(currentDocument.size)}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={isLoading || uploading}
              className="text-red-500 hover:text-red-700"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Upload Area */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={cn(
            "relative border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer",
            dragActive
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 hover:border-gray-400"
          )}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleChange}
            accept={acceptedTypes.join(",")}
            disabled={uploading || isLoading}
            className="hidden"
          />

          {uploading ? (
            <div className="space-y-2">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500" />
              <p className="text-sm text-gray-600">Uploading...</p>
              <Progress value={uploadProgress} className="w-full" />
              <p className="text-xs text-gray-500">{uploadProgress}%</p>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload className="w-8 h-8 mx-auto text-gray-400" />
              <div>
                <p className="text-sm font-medium text-gray-700">
                  Drop file here or click to browse
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Supported formats: {acceptedTypes.join(", ")}
                </p>
                <p className="text-xs text-gray-500">
                  Max size: {formatFileSize(maxSize)}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Upload Button */}
        <Button
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || isLoading}
          className="w-full"
        >
          <Upload className="w-4 h-4 mr-2" />
          {currentDocument ? "Replace Document" : "Upload Document"}
        </Button>
      </CardContent>
    </Card>
  );
};

// Bonus: Loader component import for the loading state
import { Loader2 } from "lucide-react";
