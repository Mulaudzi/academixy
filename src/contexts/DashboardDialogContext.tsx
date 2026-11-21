import { ReactNode, useState, useCallback } from "react";
import { FeatureDialog, ExportDialog, AnnouncementDialog } from "@/components/modals";
import { DialogContext } from "./dashboard-dialog-state";

type DialogType = 
  | "announcement" 
  | "export-students" 
  | "export-academics"
  | "coming-soon"
  | null;

interface DashboardDialogProviderProps {
  children: ReactNode;
}

export function DashboardDialogProvider({ children }: DashboardDialogProviderProps) {
  const [dialogType, setDialogType] = useState<DialogType>(null);
  const [comingSoonTitle, setComingSoonTitle] = useState("");
  const [comingSoonDescription, setComingSoonDescription] = useState("");

  const openAnnouncement = useCallback(() => {
    setDialogType("announcement");
  }, []);

  const openStudentExport = useCallback(() => {
    setDialogType("export-students");
  }, []);

  const openAcademicsExport = useCallback(() => {
    setDialogType("export-academics");
  }, []);

  const openComingSoon = useCallback((title: string, description?: string) => {
    setComingSoonTitle(title);
    setComingSoonDescription(description || "This feature is being prepared and will be available soon.");
    setDialogType("coming-soon");
  }, []);

  const closeDialog = useCallback(() => {
    setDialogType(null);
  }, []);

  return (
    <DialogContext.Provider value={{ openAnnouncement, openStudentExport, openAcademicsExport, openComingSoon }}>
      {children}

      {/* Announcement Dialog */}
      <AnnouncementDialog 
        open={dialogType === "announcement"} 
        onOpenChange={(open) => !open && closeDialog()} 
      />

      {/* Export Students Dialog */}
      <ExportDialog
        open={dialogType === "export-students"}
        onOpenChange={(open) => !open && closeDialog()}
        title="Export Students"
        description="Export student data in your preferred format."
      />

      {/* Export Academics Dialog */}
      <ExportDialog
        open={dialogType === "export-academics"}
        onOpenChange={(open) => !open && closeDialog()}
        title="Export Academic Records"
        description="Export grades and academic performance data."
      />

      {/* Coming Soon Dialog */}
      <FeatureDialog
        open={dialogType === "coming-soon"}
        onOpenChange={(open) => !open && closeDialog()}
        title={comingSoonTitle}
        description={comingSoonDescription}
        isComingSoon
      />
    </DialogContext.Provider>
  );
}
