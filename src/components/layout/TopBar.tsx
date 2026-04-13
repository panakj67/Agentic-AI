import { Search, User, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NotificationDropdown } from "@/components/layout/NotificationDropdown";
import { useSidebarState } from "@/components/layout/AppSidebar";
import type { ReactNode } from "react";

interface TopBarProps {
  title: string;
  subtitle?: ReactNode;
  onMenuToggle?: () => void;
}

export function TopBar({ title, subtitle, onMenuToggle }: TopBarProps) {
  const { toggleMobile } = useSidebarState();
  const handleMenu = onMenuToggle || toggleMobile;

  return (
    <header className="flex items-center justify-between h-14 px-3 sm:px-4 md:px-6 border-b bg-card shrink-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Button variant="ghost" size="icon" className="md:hidden text-muted-foreground h-8 w-8" onClick={handleMenu}>
          <Menu className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-sm sm:text-base font-semibold text-foreground truncate">{title}</h1>
          {subtitle && (
            <p className="text-xs text-muted-foreground truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <ThemeToggle />
        <Button variant="ghost" size="icon" className="text-muted-foreground hidden sm:inline-flex">
          <Search className="h-4 w-4" />
        </Button>
        <NotificationDropdown />
        <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center">
          <User className="h-4 w-4 text-muted-foreground" />
        </div>
      </div>
    </header>
  );
}
