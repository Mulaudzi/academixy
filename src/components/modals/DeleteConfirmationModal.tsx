import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, AlertTriangle, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AssociatedData } from "@/hooks/useReferentialCheck";

interface DeleteConfirmationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  isLoading?: boolean;
  isCheckingAssociations?: boolean;
  associations?: AssociatedData[];
  warnings?: string[];
  canDelete?: boolean;
}

export function DeleteConfirmationModal({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  isLoading = false,
  isCheckingAssociations = false,
  associations = [],
  warnings = [],
  canDelete = true,
}: DeleteConfirmationModalProps) {
  const hasAssociations = associations.length > 0;
  const hasWarnings = warnings.length > 0;
  const showWarningSection = hasAssociations || hasWarnings;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {showWarningSection && (
              <AlertTriangle className="w-5 h-5 text-warning" />
            )}
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              <p>{description}</p>
              
              {isCheckingAssociations && (
                <div className="flex items-center gap-2 text-muted-foreground p-3 bg-muted/50 rounded-lg">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Checking for associated data...</span>
                </div>
              )}

              {!isCheckingAssociations && hasAssociations && (
                <div className="p-3 bg-warning/10 border border-warning/20 rounded-lg space-y-2">
                  <div className="flex items-center gap-2 text-warning font-medium text-sm">
                    <AlertTriangle className="w-4 h-4" />
                    This record has associated data:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {associations.map((assoc, index) => (
                      <Badge 
                        key={index} 
                        variant="outline" 
                        className="bg-background text-foreground border-warning/30"
                      >
                        {assoc.count} {assoc.label}{assoc.count > 1 ? 's' : ''}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Deleting this record may affect the associated data listed above.
                  </p>
                </div>
              )}

              {!isCheckingAssociations && hasWarnings && (
                <div className="p-3 bg-muted/50 border border-border rounded-lg space-y-1">
                  <div className="flex items-center gap-2 text-muted-foreground text-sm">
                    <Info className="w-4 h-4" />
                    <span className="font-medium">Note:</span>
                  </div>
                  <ul className="text-xs text-muted-foreground list-disc list-inside">
                    {warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              {!canDelete && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                  <p className="text-sm text-destructive">
                    This record cannot be deleted because it has critical dependencies. 
                    Please remove the associated data first.
                  </p>
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading || isCheckingAssociations}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            disabled={isLoading || isCheckingAssociations || !canDelete}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : isCheckingAssociations ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Checking...
              </>
            ) : hasAssociations ? (
              "Delete Anyway"
            ) : (
              "Delete"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
