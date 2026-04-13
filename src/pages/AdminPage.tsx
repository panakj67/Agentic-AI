import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Users, Zap, Server, AlertTriangle, Activity, TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";

const adminStats = [
  { label: "Active Users", value: "1,234", icon: Users },
  { label: "Running Tasks", value: "89", icon: Zap },
  { label: "API Calls Today", value: "45.2K", icon: Server },
  { label: "Errors (24h)", value: "7", icon: AlertTriangle },
];

const apiUsageData = [
  { hour: "00", calls: 1200 },
  { hour: "04", calls: 800 },
  { hour: "08", calls: 3400 },
  { hour: "12", calls: 5200 },
  { hour: "16", calls: 4800 },
  { hour: "20", calls: 2100 },
];

const recentErrors = [
  { message: "Rate limit exceeded for weather API", time: "14:32", count: 3 },
  { message: "Timeout connecting to search provider", time: "12:15", count: 1 },
  { message: "Invalid response from email service", time: "09:48", count: 2 },
  { message: "Memory allocation exceeded for document parsing", time: "07:22", count: 1 },
];

export default function AdminPage() {
  return (
    <DashboardLayout title="Admin" subtitle="System monitoring and management">
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {adminStats.map((stat) => (
          <div key={stat.label} className="bg-card border rounded-xl p-5 animate-fade-in">
            <div className="h-9 w-9 rounded-lg bg-accent flex items-center justify-center mb-3">
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="text-2xl font-bold text-foreground">{stat.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-card border rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-foreground">API Usage (Today)</h3>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={apiUsageData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(240, 3.7%, 15.9%)" />
                <XAxis dataKey="hour" tick={{ fontSize: 12, fill: "hsl(240, 5%, 64.9%)" }} />
                <YAxis tick={{ fontSize: 12, fill: "hsl(240, 5%, 64.9%)" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(240, 10%, 5.5%)",
                    border: "1px solid hsl(240, 3.7%, 15.9%)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="calls" fill="hsl(217, 91%, 60%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card border rounded-xl p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Recent Errors</h3>
          <div className="space-y-3">
            {recentErrors.map((error, i) => (
              <div key={i} className="flex items-start gap-3 p-3 bg-destructive/5 border border-destructive/10 rounded-lg">
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">{error.message}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {error.time} • {error.count} occurrence{error.count > 1 ? "s" : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
