import { useState, createContext, useContext, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  MessageSquare,
  LayoutDashboard,
  TrendingUp,
  ListTodo,
  BookOpen,
  FileText,
  Bell,
  Settings,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Shield,
  X,
  Zap,
  Calendar,
  Menu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

interface SidebarContextType {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggleMobile: () => void;
}

const SidebarContext = createContext<SidebarContextType>({
  collapsed: false,
  setCollapsed: () => {},
  toggleMobile: () => {},
});

export const useSidebarState = () => useContext(SidebarContext);

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/app" },
  { icon: MessageSquare, label: "Chat", path: "/app/chat" },
  { icon: ListTodo, label: "Tasks", path: "/app/tasks" },
  { icon: BookOpen, label: "Knowledge Base", path: "/app/knowledge" },
  { icon: FileText, label: "Files", path: "/app/files" },
  { icon: Bell, label: "Notifications", path: "/app/notifications" },
  { icon: Zap, label: "Automations", path: "/app/automations" },
  { icon: Calendar, label: "Calendar", path: "/app/calendar" },
  { icon: TrendingUp, label: "Market & News", path: "/app/market" },
];

const bottomItems = [
  { icon: Shield, label: "Admin", path: "/app/admin" },
  { icon: Settings, label: "Settings", path: "/app/settings" },
];

function NavItem({
  icon: Icon,
  label,
  path,
  collapsed,
  onClick,
}: {
  icon: typeof LayoutDashboard;
  label: string;
  path: string;
  collapsed: boolean;
  onClick?: () => void;
}) {
  const location = useLocation();
  const isActive = location.pathname === path;

  return (
    <Link
      to={path}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
        isActive
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
        collapsed && "justify-center px-2"
      )}
      title={collapsed ? label : undefined}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span>{label}</span>}
    </Link>
  );
}

export function AppSidebar({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useIsMobile();

  const toggleMobile = () => setMobileOpen((prev) => !prev);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="flex items-center justify-between gap-2 px-4 h-14 border-b shrink-0">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg gradient-agent flex items-center justify-center shrink-0">
            <Sparkles className="h-4 w-4 text-agent-blue-foreground" />
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-semibold text-foreground text-base tracking-tight">
              AI Agent
            </span>
          )}
        </div>
        {isMobile && (
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => setMobileOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 flex flex-col gap-1 p-3 overflow-y-auto scrollbar-thin">
        {navItems.map((item) => (
          <NavItem key={item.path} {...item} collapsed={!isMobile && collapsed} onClick={isMobile ? () => setMobileOpen(false) : undefined} />
        ))}
      </nav>

      {/* Bottom */}
      <div className="flex flex-col gap-1 p-3 border-t">
        {bottomItems.map((item) => (
          <NavItem key={item.path} {...item} collapsed={!isMobile && collapsed} onClick={isMobile ? () => setMobileOpen(false) : undefined} />
        ))}
        {!isMobile && (
          <Button
            variant="ghost"
            size="icon"
            className="mt-1 h-8 w-full"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        )}
      </div>
    </>
  );

  return (
    <SidebarContext.Provider value={{ collapsed, setCollapsed, toggleMobile }}>
      <div className="flex h-screen w-full overflow-hidden bg-background">
        {/* Mobile overlay */}
        {isMobile && mobileOpen && (
          <div className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
        )}

        {/* Sidebar */}
        <aside
          className={cn(
            "flex flex-col border-r bg-card shrink-0 transition-all duration-200",
            isMobile
              ? cn("fixed inset-y-0 left-0 z-50 w-64", mobileOpen ? "translate-x-0" : "-translate-x-full")
              : collapsed ? "w-16" : "w-60"
          )}
        >
          {sidebarContent}
        </aside>

        {/* Main content */}
        <main className="flex-1 flex flex-col overflow-hidden min-w-0">
          {children}
        </main>
      </div>
    </SidebarContext.Provider>
  );
}
