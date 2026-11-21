import { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useDashboardDialogContext } from "@/contexts/dashboard-dialog-state";

interface Action {
  id: string;
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  variant?: "default" | "outline" | "gold";
  dialogType?: "announcement" | "export-students" | "export-academics" | "coming-soon";
}

interface QuickActionsProps {
  title: string;
  actions: Action[];
}

export const QuickActions = ({ title, actions }: QuickActionsProps) => {
  const navigate = useNavigate();
  const { openAnnouncement, openStudentExport, openAcademicsExport, openComingSoon } = useDashboardDialogContext();

  const handleClick = (action: Action) => {
    if (action.onClick) {
      action.onClick();
    } else if (action.dialogType) {
      switch (action.dialogType) {
        case "announcement":
          openAnnouncement();
          break;
        case "export-students":
          openStudentExport();
          break;
        case "export-academics":
          openAcademicsExport();
          break;
        case "coming-soon":
          openComingSoon(action.label);
          break;
      }
    } else if (action.href) {
      navigate(action.href);
    } else {
      // Fallback: open coming soon dialog
      openComingSoon(action.label);
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader>
        <CardTitle className="font-display text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.id}
                variant={action.variant || "outline"}
                className="h-auto py-4 flex-col gap-2"
                onClick={() => handleClick(action)}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs">{action.label}</span>
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};
