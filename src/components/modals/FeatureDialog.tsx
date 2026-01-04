import { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Info, Clock } from "lucide-react";

interface FeatureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  isComingSoon?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
  primaryAction?: {
    label: string;
    onClick: () => void;
    variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "gold" | "goldOutline";
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export function FeatureDialog({
  open,
  onOpenChange,
  title,
  description,
  isComingSoon = false,
  icon,
  children,
  primaryAction,
  secondaryAction,
}: FeatureDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md animate-scale-in">
        <DialogHeader className="text-center sm:text-left">
          <div className="flex items-center gap-3">
            {icon ? (
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                {icon}
              </div>
            ) : isComingSoon ? (
              <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-warning" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-primary" />
              </div>
            )}
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
          </div>
          {description && (
            <DialogDescription className="mt-3 text-muted-foreground">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>

        {isComingSoon && !children && (
          <div className="py-4 px-4 bg-warning/5 border border-warning/20 rounded-lg text-center">
            <p className="text-sm text-foreground">
              This feature is being prepared and will be available soon.
            </p>
          </div>
        )}

        {children && <div className="py-2">{children}</div>}

        <DialogFooter className="flex-col sm:flex-row gap-2 mt-4">
          {secondaryAction && (
            <Button
              variant="outline"
              onClick={secondaryAction.onClick}
              className="w-full sm:w-auto"
            >
              {secondaryAction.label}
            </Button>
          )}
          {primaryAction ? (
            <Button
              variant={primaryAction.variant || "default"}
              onClick={primaryAction.onClick}
              className="w-full sm:w-auto"
            >
              {primaryAction.label}
            </Button>
          ) : (
            <Button
              variant="default"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto"
            >
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
