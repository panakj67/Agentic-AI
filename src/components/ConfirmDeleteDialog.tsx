import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Trash2, LucideIcon, Loader2 } from "lucide-react";
import { ReactNode } from "react";
import { createPortal } from "react-dom";

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  icon?: LucideIcon;
  confirmVariant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "agent";
  confirmClassName?: string;
  busy?: boolean;
  className?: string;
  overlayClassName?: string;
}

export function ConfirmDeleteDialog({
  open,
  title,
  description,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  icon: Icon = Trash2,
  confirmVariant,
  confirmClassName,
  busy = false,
  className,
  overlayClassName,
}: ConfirmDeleteDialogProps) {
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className={cn(
          "absolute inset-0 bg-background/70 backdrop-blur-sm",
          overlayClassName
        )}
        onClick={onCancel}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        aria-describedby="confirm-delete-desc"
        className={cn(
          "relative z-10 w-full max-w-xl rounded-2xl border border-border/60 bg-gradient-to-br from-background via-background to-agent-blue/5 shadow-[0_28px_80px_-40px_hsl(var(--agent-blue)/0.45)] p-5 sm:p-6 overflow-hidden isolate",
          className
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="absolute -top-16 -right-16 h-40 w-40 rounded-full bg-agent-blue/15 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-agent-blue/10 blur-2xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-start gap-4 relative z-10">
          <div className="h-12 w-12 rounded-2xl gradient-agent text-agent-blue-foreground flex items-center justify-center shadow-[0_12px_24px_-12px_hsl(var(--agent-blue)/0.8)]">
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 id="confirm-delete-title" className="text-lg sm:text-xl font-semibold text-foreground">
              {title}
            </h3>
            <p id="confirm-delete-desc" className="text-sm text-muted-foreground mt-1">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-row gap-2 justify-end relative z-10">
          <Button
            type="button"
            variant="secondary"
            className="h-10 rounded-xl relative z-10 pointer-events-auto"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            className={cn(
              "h-10 rounded-xl relative z-10 pointer-events-auto",
              confirmClassName
            )}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
