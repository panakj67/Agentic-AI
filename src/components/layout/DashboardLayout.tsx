import { AppSidebar } from "@/components/layout/AppSidebar";
import { TopBar } from "@/components/layout/TopBar";
import { ReactNode } from "react";

interface DashboardLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

export function DashboardLayout({ children, title, subtitle }: DashboardLayoutProps) {
  return (
    <AppSidebar>
      <TopBar title={title} subtitle={subtitle} />
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 scrollbar-thin">{children}</div>
    </AppSidebar>
  );
}
