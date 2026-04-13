import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { CheckCircle2, AlertCircle, Info, Clock, Check, Loader2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const typeConfig = {
  success: { icon: CheckCircle2, color: "text-agent-green" },
  error: { icon: AlertCircle, color: "text-destructive" },
  info: { icon: Info, color: "text-agent-blue" },
  warning: { icon: AlertCircle, color: "text-agent-amber" },
};

export default function NotificationsPage() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedNotification, setSelectedNotification] = useState<any | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setNotifications(data || []);
      setLoading(false);
    });
  }, [user]);

  const markAllRead = async () => {
    await supabase.from("notifications").update({ read: true }).eq("read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const setReadState = async (id: string, read: boolean) => {
    await supabase.from("notifications").update({ read }).eq("id", id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
    if (selectedNotification?.id === id) {
      setSelectedNotification((prev: any) => (prev ? { ...prev, read } : prev));
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <DashboardLayout title="Notifications" subtitle="Stay updated on your agent activity">
      <div className="flex items-center justify-between mb-6">
        <span className="text-sm text-muted-foreground">{unreadCount} unread</span>
        {unreadCount > 0 && (
          <Button variant="ghost" size="sm" className="text-xs" onClick={markAllRead}>
            <Check className="h-3 w-3" /> Mark all read
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : notifications.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground"><p>No notifications yet.</p></div>
      ) : (
        <div className="space-y-2">
          {notifications.map((notif) => {
            const config = typeConfig[notif.type as keyof typeof typeConfig] || typeConfig.info;
            const Icon = config.icon;
            return (
              <div
                key={notif.id}
                className={cn(
                  "bg-card border rounded-xl p-3 sm:p-4 flex items-start gap-3 animate-fade-in transition-colors cursor-pointer group",
                  !notif.read && "border-agent-blue/30 bg-agent-blue/5"
                )}
                onClick={() => setSelectedNotification(notif)}
              >
                <Icon className={cn("h-5 w-5 shrink-0 mt-0.5", config.color)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{notif.title}</p>
                    {!notif.read && <div className="h-2 w-2 rounded-full bg-agent-blue shrink-0" />}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Click to view details</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(notif.created_at).toLocaleDateString()}
                  </span>
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                    {notif.read ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReadState(notif.id, false);
                        }}
                        title="Mark as unread"
                      >
                        <Circle className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReadState(notif.id, true);
                        }}
                        title="Mark as read"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!selectedNotification} onOpenChange={(open) => !open && setSelectedNotification(null)}>
        <DialogContent className="summary-dialog max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">{selectedNotification?.title}</DialogTitle>
          </DialogHeader>
          {selectedNotification && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span>{new Date(selectedNotification.created_at).toLocaleString()}</span>
                {!selectedNotification.read && <span className="text-agent-blue">Unread</span>}
              </div>
              <div className="text-sm text-muted-foreground prose prose-sm dark:prose-invert max-w-none [&>p]:my-1 [&>ul]:my-1 [&>ol]:my-1 [&_strong]:text-foreground">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedNotification.message}</ReactMarkdown>
              </div>
              <div className="flex items-center gap-2 justify-end">
                {selectedNotification.read ? (
                  <Button variant="outline" size="sm" onClick={() => setReadState(selectedNotification.id, false)}>
                    <Circle className="h-3.5 w-3.5 mr-1" />
                    Mark unread
                  </Button>
                ) : (
                  <Button variant="default" size="sm" onClick={() => setReadState(selectedNotification.id, true)}>
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    Mark read
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
