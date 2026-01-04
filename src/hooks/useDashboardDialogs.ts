import { useState, useCallback } from "react";

export type DialogType = 
  | "announcement" 
  | "export-students" 
  | "export-academics"
  | "parent-communication"
  | "coming-soon"
  | null;

interface DialogState {
  type: DialogType;
  title?: string;
  description?: string;
}

export function useDashboardDialogs() {
  const [dialogState, setDialogState] = useState<DialogState>({ type: null });

  const openDialog = useCallback((type: DialogType, title?: string, description?: string) => {
    setDialogState({ type, title, description });
  }, []);

  const closeDialog = useCallback(() => {
    setDialogState({ type: null });
  }, []);

  const openAnnouncementDialog = useCallback(() => {
    openDialog("announcement");
  }, [openDialog]);

  const openStudentExportDialog = useCallback(() => {
    openDialog("export-students", "Export Students", "Export student data in your preferred format.");
  }, [openDialog]);

  const openAcademicsExportDialog = useCallback(() => {
    openDialog("export-academics", "Export Academics", "Export academic records in your preferred format.");
  }, [openDialog]);

  const openParentCommunicationDialog = useCallback(() => {
    openDialog("parent-communication", "Parent Communication", "Send messages and updates to parents.");
  }, [openDialog]);

  const openComingSoonDialog = useCallback((title: string) => {
    openDialog("coming-soon", title, "This feature is being prepared and will be available soon.");
  }, [openDialog]);

  return {
    dialogState,
    openDialog,
    closeDialog,
    openAnnouncementDialog,
    openStudentExportDialog,
    openAcademicsExportDialog,
    openParentCommunicationDialog,
    openComingSoonDialog,
  };
}
