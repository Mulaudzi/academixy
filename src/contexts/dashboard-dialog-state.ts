import { createContext, useContext } from "react";

export interface DialogContextType {
  openAnnouncement: () => void;
  openStudentExport: () => void;
  openAcademicsExport: () => void;
  openComingSoon: (title: string, description?: string) => void;
}

export const DialogContext = createContext<DialogContextType | undefined>(undefined);

export function useDashboardDialogContext() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error("useDashboardDialogContext must be used within a DashboardDialogProvider");
  }
  return context;
}
