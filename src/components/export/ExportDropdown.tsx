import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";

interface ExportDropdownProps {
  module: string;
  data?: any[];
  filename?: string;
  filters?: Record<string, string>;
}

export function ExportDropdown({ module, data, filename, filters }: ExportDropdownProps) {
  const [isExporting, setIsExporting] = useState<"pdf" | "csv" | null>(null);

  const buildQueryString = (format: string) => {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }
    return params.toString() ? `?${params.toString()}` : "";
  };

  const downloadFromApi = async (format: "pdf" | "csv") => {
    setIsExporting(format);
    try {
      const queryString = buildQueryString(format);
      const response = await fetch(`${api.getBaseUrl()}/export/${module}/${format}${queryString}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${api.getToken()}`,
        },
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        const extension = format === "pdf" ? "pdf" : "csv";
        link.download = `${filename || module}_${new Date().toISOString().split("T")[0]}.${extension}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success(`${format.toUpperCase()} exported successfully`);
      } else {
        // Fallback to client-side generation
        if (format === "csv") {
          downloadCSV();
        } else {
          generateClientSidePDF();
        }
      }
    } catch (error) {
      // Fallback to client-side generation
      if (format === "csv") {
        downloadCSV();
      } else {
        generateClientSidePDF();
      }
    } finally {
      setIsExporting(null);
    }
  };

  const downloadCSV = () => {
    if (!data || data.length === 0) {
      toast.error("No data to export");
      return;
    }

    try {
      const headers = Object.keys(data[0]);
      const csvContent = [
        headers.join(","),
        ...data.map((row) =>
          headers.map((header) => {
            const value = row[header];
            if (Array.isArray(value)) {
              return `"${value.join("; ")}"`;
            }
            if (typeof value === "object" && value !== null) {
              return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
            }
            if (typeof value === "string" && (value.includes(",") || value.includes('"'))) {
              return `"${value.replace(/"/g, '""')}"`;
            }
            return value ?? "";
          }).join(",")
        ),
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename || module}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      toast.success("CSV exported successfully");
    } catch (error) {
      toast.error("Failed to export CSV");
    }
  };

  const generateClientSidePDF = () => {
    if (!data || data.length === 0) {
      toast.error("No data to export");
      return;
    }

    const headers = Object.keys(data[0]);
    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${filename || module} Export</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { color: #333; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f4f4f4; font-weight: bold; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            .footer { margin-top: 20px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <h1>${module.charAt(0).toUpperCase() + module.slice(1)} Report</h1>
          <p>Generated on: ${new Date().toLocaleString()}</p>
          <table>
            <thead>
              <tr>
                ${headers.map((h) => `<th>${h.replace(/_/g, " ").toUpperCase()}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${data.map((row) => `
                <tr>
                  ${headers.map((h) => {
                    const value = row[h];
                    if (Array.isArray(value)) return `<td>${value.join(", ")}</td>`;
                    if (typeof value === "object" && value !== null) return `<td>${JSON.stringify(value)}</td>`;
                    return `<td>${value ?? ""}</td>`;
                  }).join("")}
                </tr>
              `).join("")}
            </tbody>
          </table>
          <div class="footer">
            <p>Total Records: ${data.length}</p>
            <p>Academixy School Management System</p>
          </div>
        </body>
      </html>
    `;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(htmlContent);
      printWindow.document.close();
      printWindow.print();
      toast.success("PDF ready for print/save");
    } else {
      toast.error("Please allow popups to export PDF");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={!!isExporting}>
          {isExporting ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Download className="w-4 h-4 mr-2" />
          )}
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-popover">
        <DropdownMenuItem onClick={() => downloadFromApi("csv")} disabled={isExporting === "csv"}>
          <FileSpreadsheet className="w-4 h-4 mr-2" />
          {isExporting === "csv" ? "Exporting..." : "Export as CSV"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => downloadFromApi("pdf")} disabled={isExporting === "pdf"}>
          <FileText className="w-4 h-4 mr-2" />
          {isExporting === "pdf" ? "Exporting..." : "Export as PDF"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
