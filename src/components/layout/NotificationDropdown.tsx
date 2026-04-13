import { useState, useEffect } from "react";
import { Bell, CheckCircle2, AlertCircle, Info, Clock, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";

const typeConfig = {
  success: { icon: CheckCircle2, color: "text-agent-green" },
  error: { icon: AlertCircle, color: "text-destructive" },
  info: { icon: Info, color: "text-agent-blue" },
  warning: { icon: AlertCircle, color: "text-agent-amber" },
};

export function NotificationDropdown() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);

  const fetchNotifications = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("read", false)
      .order("created_at", { ascending: false });
    setNotifications(data || []);
    setUnreadCount((data || []).length);
  };

  useEffect(() => {
    if (!user) return;
    fetchNotifications();

    const channel = supabase
      .channel("dropdown-notifications")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => fetchNotifications()
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const markAllRead = async () => {
    await supabase.from("notifications").update({ read: true }).eq("read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const timeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="text-muted-foreground relative">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[92vw] max-w-[26rem] sm:w-80 p-0"
      >
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-foreground">Notifications</span>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" className="text-xs h-auto py-1 px-2" onClick={markAllRead}>
              <Check className="h-3 w-3 mr-1" /> Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <ScrollArea
          className="
            h-[60vh] sm:h-72
            [&_[data-orientation=vertical]]:w-[8px]
            [&_[data-radix-scroll-area-thumb]]:bg-transparent
            hover:[&_[data-radix-scroll-area-thumb]]:bg-border/60
          "
        >
        {/* <ScrollArea className="h-[60vh] sm:h-72 [&_[data-radix-scroll-area-scrollbar]]:!w-[0px] [&_[data-radix-scroll-area-scrollbar]]:!p-0 [&_[data-radix-scroll-area-scrollbar]]:bg-transparent [&_[data-radix-scroll-area-thumb]]:bg-border/30 [&_[data-radix-scroll-area-thumb]]:rounded-full hover:[&_[data-radix-scroll-area-thumb]]:bg-border/50"> */}
          {notifications.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">No notifications yet</p>
          ) : (
            notifications.map((notif) => {
              const config = typeConfig[notif.type as keyof typeof typeConfig] || typeConfig.info;
              const Icon = config.icon;
              return (
                <div
                  key={notif.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3 px-4 py-3 hover:bg-accent/50 transition-colors cursor-default",
                    !notif.read && "bg-accent/20"
                  )}
                >
                  <Icon className={cn("h-4 w-4 shrink-0 mt-0.5", config.color)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium text-foreground line-clamp-1">{notif.title}</p>
                      {!notif.read && <div className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-3 sm:line-clamp-2">{notif.message}</p>
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0 mt-0.5 sm:ml-2">
                    {timeAgo(notif.created_at)}
                  </span>
                </div>
              );
            })
          )}
        </ScrollArea>
        <DropdownMenuSeparator className="m-0" />
        <button
          className="w-full text-center text-xs text-primary py-2.5 hover:bg-accent/50 transition-colors"
          onClick={() => { setOpen(false); navigate("/app/notifications"); }}
        >
          View all notifications
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
