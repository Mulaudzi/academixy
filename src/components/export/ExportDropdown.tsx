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
import { useAuth } from "@/contexts/AuthContext";
import { useRequestLease } from "@/hooks/useRequestLease";
import api from "@/lib/api";
import { canAct } from "@/config/navigationAccess";

interface ExportDropdownProps {
  module: string;
  // Retained for caller compatibility. Cached rows never authorize an export.
  data?: Record<string, unknown>[];
  filename?: string;
  filters?: Record<string, string>;
}
export function ExportDropdown({ module, filename, filters }: ExportDropdownProps) {
  const { user, currentSchoolId, currentViewRole, isAuthenticated } = useAuth();
  const token = api.getToken();
  const query = new URLSearchParams(
    Object.entries(filters ?? {}).filter(([, value]) => !!value).sort(([a], [b]) => a.localeCompare(b)),
  ).toString();
  const scope = JSON.stringify([user?.id, user?.role, currentSchoolId, currentViewRole, isAuthenticated, token, module, query, filename]);
  const formats = (["csv", "pdf"] as const).filter(format => canAct(user, `export:${module}:${format}`));
  if (!formats.length || !isAuthenticated || !token) return null;
  return <ScopedExport formats={formats} key={scope} scope={scope} module={module} filename={filename} query={query} token={token} enabled={!!user && isAuthenticated && !!token} />;
}

function ScopedExport({ scope, module, filename, query, token, enabled, formats }: {
  scope: string; module: string; filename?: string; query: string; token: string | null; enabled: boolean; formats: readonly ("csv" | "pdf")[];
}) {
  const [isExporting, setIsExporting] = useState<"pdf" | "csv" | null>(null);
  const begin = useRequestLease(scope);

  const downloadFromApi = async (format: "pdf" | "csv") => {
    if (!enabled || isExporting || !formats.includes(format)) return;
    const lease = begin('export');
    const current = () => lease.current() && api.getToken() === token;
    if (!current()) { lease.finish(); return; }
    setIsExporting(format);
    try {
      const response = await fetch(`${api.getBaseUrl()}/export/${encodeURIComponent(module)}/${format}${query ? `?${query}` : ''}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        signal: lease.signal,
        cache: "no-store",
      });
      if (!current()) return;
      if (!response.ok) throw new Error(`Export refused (${response.status}). Please refresh and try again.`);
      const contentType = response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
      if (contentType !== (format === "pdf" ? "application/pdf" : "text/csv")) {
        throw new Error("Unexpected export response. Please refresh and try again.");
      }
      const blob = await response.blob();
      if (!current()) return;
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = `${filename || module}_${new Date().toISOString().split("T")[0]}.${format}`;
        document.body.appendChild(link);
        try { link.click(); } finally { link.remove(); }
      } finally { URL.revokeObjectURL(url); }
      toast.success(`${format.toUpperCase()} exported successfully`);
    } catch (error) {
      if (current()) toast.error(error instanceof Error ? error.message : "Unable to export. Please try again.");
    } finally {
      if (lease.current()) setIsExporting(null);
      lease.finish();
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={!enabled || !!isExporting}>
          {isExporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-popover">
        {formats.includes("csv") && <DropdownMenuItem onClick={() => void downloadFromApi("csv")} disabled={!enabled || !!isExporting}>
          <FileSpreadsheet className="w-4 h-4 mr-2" />
          {isExporting === "csv" ? "Exporting..." : "Export as CSV"}
        </DropdownMenuItem>}
        {formats.includes("pdf") && <DropdownMenuItem onClick={() => void downloadFromApi("pdf")} disabled={!enabled || !!isExporting}>
          <FileText className="w-4 h-4 mr-2" />
          {isExporting === "pdf" ? "Exporting..." : "Export as PDF"}
        </DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
