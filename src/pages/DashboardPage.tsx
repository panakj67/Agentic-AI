import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import {
  MessageSquare, Zap, FileText, Bell, ArrowUpRight, Activity, Clock, Loader2,
  CheckCircle2, BarChart3, TrendingUp, Sparkles, PlayCircle, BookOpenCheck, Workflow,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip,
  BarChart, Bar, PieChart, Pie, Cell, Legend, Sector,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { format, subDays, startOfDay, eachDayOfInterval } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";

interface DailyCount {
  date: string;
  label: string;
  conversations: number;
  messages: number;
  tasks_created: number;
  tasks_completed: number;
}

const CHART_COLORS = {
  primary: "hsl(217, 91%, 60%)",
  purple: "hsl(262, 83%, 58%)",
  green: "hsl(142, 71%, 45%)",
  amber: "hsl(38, 92%, 50%)",
  red: "hsl(0, 84%, 60%)",
};

const STATUS_COLOR_MAP: Record<string, string> = {
  completed: CHART_COLORS.green,
  pending: CHART_COLORS.primary,
  "in-progress": CHART_COLORS.amber,
  running: CHART_COLORS.amber,
  failed: CHART_COLORS.red,
  todo: CHART_COLORS.purple,
};

const getStatusColor = (status: string) =>
  STATUS_COLOR_MAP[status.toLowerCase()] || CHART_COLORS.primary;

const PIE_COLORS = [CHART_COLORS.green, CHART_COLORS.primary, CHART_COLORS.amber, CHART_COLORS.red];

export default function DashboardPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [stats, setStats] = useState({ conversations: 0, tasks: 0, documents: 0, notifications: 0 });
  const [tasksByStatus, setTasksByStatus] = useState<{ name: string; value: number }[]>([]);
  const [tasksByPriority, setTasksByPriority] = useState<{ name: string; value: number }[]>([]);
  const [dailyData, setDailyData] = useState<DailyCount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const last7 = subDays(new Date(), 6);
    const days = eachDayOfInterval({ start: startOfDay(last7), end: startOfDay(new Date()) });

    Promise.all([
      // Counts
      supabase.from("conversations").select("id", { count: "exact", head: true }),
      supabase.from("tasks").select("id", { count: "exact", head: true }),
      supabase.from("documents").select("id", { count: "exact", head: true }),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("read", false),
      // Task breakdowns
      supabase.from("tasks").select("status"),
      supabase.from("tasks").select("priority"),
      // Daily activity (last 7 days)
      supabase.from("conversations").select("created_at").gte("created_at", last7.toISOString()),
      supabase.from("messages").select("created_at, conversation_id").gte("created_at", last7.toISOString()),
      supabase.from("tasks").select("created_at, status, updated_at").gte("created_at", last7.toISOString()),
    ]).then(([convos, tasks, docs, notifs, taskStatus, taskPrio, recentConvos, recentMsgs, recentTasks]) => {
      setStats({
        conversations: convos.count || 0,
        tasks: tasks.count || 0,
        documents: docs.count || 0,
        notifications: notifs.count || 0,
      });

      // Task status breakdown
      const statusMap: Record<string, number> = {};
      (taskStatus.data || []).forEach((t) => {
        const s = t.status || "unknown";
        statusMap[s] = (statusMap[s] || 0) + 1;
      });
      setTasksByStatus(Object.entries(statusMap).map(([name, value]) => ({ name, value })));

      // Task priority breakdown
      const prioMap: Record<string, number> = {};
      (taskPrio.data || []).forEach((t) => {
        const p = t.priority || "medium";
        prioMap[p] = (prioMap[p] || 0) + 1;
      });
      setTasksByPriority(Object.entries(prioMap).map(([name, value]) => ({ name, value })));

      // Daily data
      const daily: DailyCount[] = days.map((day) => {
        const dateStr = format(day, "yyyy-MM-dd");
        const label = format(day, "EEE");
        const convCount = (recentConvos.data || []).filter(
          (c) => format(new Date(c.created_at), "yyyy-MM-dd") === dateStr
        ).length;
        const msgCount = (recentMsgs.data || []).filter(
          (m) => format(new Date(m.created_at), "yyyy-MM-dd") === dateStr
        ).length;
        const tcCreated = (recentTasks.data || []).filter(
          (t) => format(new Date(t.created_at), "yyyy-MM-dd") === dateStr
        ).length;
        const tcCompleted = (recentTasks.data || []).filter(
          (t) => t.status === "completed" && t.updated_at && format(new Date(t.updated_at), "yyyy-MM-dd") === dateStr
        ).length;
        return { date: dateStr, label, conversations: convCount, messages: msgCount, tasks_created: tcCreated, tasks_completed: tcCompleted };
      });
      setDailyData(daily);
      setLoading(false);
    });
  }, [user]);

  const completionRate = useMemo(() => {
    const total = tasksByStatus.reduce((s, t) => s + t.value, 0);
    const completed = tasksByStatus.find((t) => t.name === "completed")?.value || 0;
    return total > 0 ? Math.round((completed / total) * 100) : 0;
  }, [tasksByStatus]);

  const totalMessages = useMemo(() => dailyData.reduce((s, d) => s + d.messages, 0), [dailyData]);

  const statCards = [
    { label: "Conversations", value: stats.conversations, icon: MessageSquare, color: "text-primary" },
    { label: "Tasks", value: stats.tasks, icon: Zap, color: "text-agent-amber" },
    { label: "Documents", value: stats.documents, icon: FileText, color: "text-agent-green" },
    { label: "Unread Alerts", value: stats.notifications, icon: Bell, color: "text-destructive" },
  ];

  // Custom glass-morphism tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-xl border border-border/50 bg-background/80 backdrop-blur-xl shadow-2xl px-4 py-3 min-w-[140px]">
        {label && <p className="text-xs font-medium text-muted-foreground mb-2">{label}</p>}
        <div className="space-y-1.5">
          {payload.map((entry: any, i: number) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                <span className="text-xs text-muted-foreground">{entry.name}</span>
              </div>
              <span className="text-xs font-semibold text-foreground tabular-nums">{entry.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Pie chart custom tooltip
  const PieTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0];
    return (
      <div className="rounded-xl border border-border/50 bg-background/80 backdrop-blur-xl shadow-2xl px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: d.payload.fill }} />
          <span className="text-xs font-medium text-foreground capitalize">{d.name}</span>
        </div>
        <p className="text-lg font-bold text-foreground mt-1">{d.value}</p>
      </div>
    );
  };

  // Active shape for donut chart hover — smooth transitions via CSS
  const renderActiveShape = (props: any) => {
    const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
    return (
      <g style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}>
        <text x={cx} y={cy - 8} textAnchor="middle" fill="hsl(var(--foreground))" className="text-sm font-bold capitalize"
          style={{ transition: "opacity 0.3s ease", opacity: 1 }}>
          {payload.name}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="hsl(var(--muted-foreground))" className="text-xs"
          style={{ transition: "opacity 0.3s ease", opacity: 1 }}>
          {value} ({(percent * 100).toFixed(0)}%)
        </text>
        <Sector
          cx={cx} cy={cy} innerRadius={innerRadius - 2} outerRadius={outerRadius + 4}
          startAngle={startAngle} endAngle={endAngle} fill={fill}
          stroke="none" opacity={0.92}
          style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)", filter: `drop-shadow(0 0 8px ${fill}44)` }}
        />
        <Sector
          cx={cx} cy={cy} innerRadius={outerRadius + 7} outerRadius={outerRadius + 10}
          startAngle={startAngle} endAngle={endAngle} fill={fill} opacity={0.25}
          style={{ transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)" }}
        />
      </g>
    );
  };

  const [activePieIndex, setActivePieIndex] = useState<number | undefined>(undefined);

  const glowHover =
    "transition-[box-shadow] duration-200 hover:shadow-[0_0_0_1px_hsl(var(--agent-blue)/0.35),0_0_16px_hsl(var(--agent-blue)/0.25)]";

  const isFirstVisit = stats.conversations === 0 && stats.tasks === 0 && stats.documents === 0;

  const onboardingSteps = [
    {
      title: "Start a concierge chat",
      description: "Tell the agent what you do and let it propose your first automations.",
      icon: MessageSquare,
      cta: { label: "Open Chat", to: "/app/chat" },
      complete: stats.conversations > 0,
    },
    {
      title: "Capture your first task",
      description: "Turn a goal into actionable tasks with priority and deadlines.",
      icon: PlayCircle,
      cta: { label: "Create Task", to: "/app/tasks" },
      complete: stats.tasks > 0,
    },
    {
      title: "Upload a knowledge source",
      description: "Drop docs or notes to unlock instant, cited answers.",
      icon: BookOpenCheck,
      cta: { label: "Add Knowledge", to: "/app/knowledge" },
      complete: stats.documents > 0,
    },
    {
      title: "Activate an automation",
      description: "Let the agent run a recurring workflow while you focus.",
      icon: Workflow,
      cta: { label: "Browse Automations", to: "/app/automations" },
      complete: stats.tasks > 0,
    },
  ];

  const completedSteps = onboardingSteps.filter((step) => step.complete).length;
  const progressPercent = Math.round((completedSteps / onboardingSteps.length) * 100);

  return (
    <DashboardLayout title="Dashboard" subtitle="Analytics & productivity insights">
      <div className="relative">
        {loading ? (
          <div className="flex justify-center py-12 relative z-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="relative z-10">
          {isFirstVisit && (
            <section className="relative overflow-hidden rounded-2xl border border-border bg-card/70 p-5 sm:p-7 mb-6">
              <div className="absolute -top-20 -right-12 h-40 w-40 rounded-full bg-agent-blue/20 blur-3xl" />
              <div className="absolute bottom-0 left-0 h-32 w-32 rounded-full bg-agent-amber/20 blur-3xl" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_hsl(var(--agent-blue)/0.12),_transparent_55%)]" />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-agent-blue/10 px-3 py-1 text-xs font-semibold text-agent-blue">
                    <Sparkles className="h-3 w-3" />
                    First visit workflow
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-foreground mt-3">
                    Build your AI command center in under 5 minutes
                  </h2>
                  <p className="text-sm sm:text-base text-muted-foreground mt-3 max-w-xl">
                    Follow the premium onboarding flow to personalize your agent, capture momentum, and unlock automation.
                  </p>

                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className={`rounded-xl border border-border bg-background/70 p-4 ${glowHover}`}>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-agent-blue/10 flex items-center justify-center">
                          <Clock className="h-5 w-5 text-agent-blue" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Estimated setup time</p>
                          <p className="text-xs text-muted-foreground">4-6 minutes</p>
                        </div>
                      </div>
                    </div>
                    <div className={`rounded-xl border border-border bg-background/70 p-4 ${glowHover}`}>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-lg bg-agent-green/10 flex items-center justify-center">
                          <CheckCircle2 className="h-5 w-5 text-agent-green" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Progress</p>
                          <p className="text-xs text-muted-foreground">{completedSteps}/{onboardingSteps.length} steps completed</p>
                        </div>
                      </div>
                      <div className="mt-3 h-2 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full gradient-agent transition-all"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button variant="agent" size="lg" asChild>
                      <Link to="/app/chat">
                        Start guided setup
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button variant="outline" size="lg" asChild>
                      <Link to="/app/settings">Personalize preferences</Link>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {onboardingSteps.map((step) => (
                    <div
                      key={step.title}
                      className={`rounded-xl border border-border bg-background/70 p-4 flex items-start gap-3 ${glowHover}`}
                    >
                      <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${step.complete ? "bg-agent-green/15" : "bg-muted"}`}>
                        <step.icon className={`h-5 w-5 ${step.complete ? "text-agent-green" : "text-muted-foreground"}`} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground">{step.title}</p>
                          {step.complete ? (
                            <span className="text-[10px] uppercase tracking-wide text-agent-green">Done</span>
                          ) : (
                            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Next</span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{step.description}</p>
                        <div className="mt-3">
                          <Button variant={step.complete ? "agent-outline" : "agent"} size="sm" asChild>
                            <Link to={step.cta.to}>{step.cta.label}</Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Stat cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {statCards.map((stat) => (
              <div key={stat.label} className={`bg-card/80 border border-border/70 rounded-xl p-5 shadow-sm animate-fade-in ${glowHover}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="h-9 w-9 rounded-lg bg-accent flex items-center justify-center">
                    <stat.icon className={`h-4 w-4 ${stat.color}`} />
                  </div>
                  <ArrowUpRight className="h-3 w-3 text-agent-green" />
                </div>
                <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Key metrics row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className={`bg-card/80 border border-border/70 rounded-xl p-5 flex items-center gap-4 shadow-sm ${glowHover}`}>
              <div className="h-11 w-11 rounded-lg bg-agent-green/10 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-agent-green" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{completionRate}%</p>
                <p className="text-xs text-muted-foreground">Task completion rate</p>
              </div>
            </div>
            <div className={`bg-card/80 border border-border/70 rounded-xl p-5 flex items-center gap-4 shadow-sm ${glowHover}`}>
              <div className="h-11 w-11 rounded-lg bg-primary/10 flex items-center justify-center">
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{totalMessages}</p>
                <p className="text-xs text-muted-foreground">Messages this week</p>
              </div>
            </div>
            <div className={`bg-card/80 border border-border/70 rounded-xl p-5 flex items-center gap-4 shadow-sm ${glowHover}`}>
              <div className="h-11 w-11 rounded-lg bg-agent-amber/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-agent-amber" />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">
                  {dailyData.reduce((s, d) => s + d.tasks_completed, 0)}
                </p>
                <p className="text-xs text-muted-foreground">Tasks completed this week</p>
              </div>
            </div>
          </div>

          {/* Charts section */}
          <Tabs defaultValue="activity" className="space-y-4">
            <TabsList className="bg-card/70 border border-border/60 backdrop-blur-md shadow-sm w-full sm:w-auto flex flex-wrap sm:flex-nowrap gap-1">
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
              <TabsTrigger value="chat">Chat Usage</TabsTrigger>
            </TabsList>

            {/* Activity tab */}
            <TabsContent value="activity">
              <div className={`group bg-card/80 border border-border/70 rounded-xl p-5 shadow-sm transition-all duration-200 hover:border-[hsl(217,91%,60%,0.3)] ${glowHover}`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Weekly Activity</h3>
                    <p className="text-xs text-muted-foreground">Conversations & messages over the last 7 days</p>
                  </div>
                  <Activity className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="h-[220px] sm:h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyData}>
                      <defs>
                        <linearGradient id="colorConv" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorMsg" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.purple} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={CHART_COLORS.purple} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} />
                      <YAxis tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} width={isMobile ? 28 : 40} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend
                        wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
                        formatter={(value: string) => <span className="text-xs text-muted-foreground ml-1">{value}</span>}
                      />
                      <Area type="monotone" dataKey="conversations" name="Conversations" stroke={CHART_COLORS.primary} fill="url(#colorConv)" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: CHART_COLORS.primary, fill: "hsl(var(--background))" }} />
                      <Area type="monotone" dataKey="messages" name="Messages" stroke={CHART_COLORS.purple} fill="url(#colorMsg)" strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: CHART_COLORS.purple, fill: "hsl(var(--background))" }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </TabsContent>

            {/* Tasks tab */}
            <TabsContent value="tasks">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Task status donut */}
                <div className={`group bg-card/80 border border-border/70 rounded-xl p-5 shadow-sm transition-all duration-200 hover:border-[hsl(217,91%,60%,0.3)] ${glowHover}`}>
                  <h3 className="text-sm font-semibold text-foreground mb-1">Tasks by Status</h3>
                  <p className="text-xs text-muted-foreground mb-4">Distribution of all tasks</p>
                  <div className="h-[220px] sm:h-[260px]">
                    {tasksByStatus.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={tasksByStatus}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={isMobile ? 35 : 50}
                            outerRadius={isMobile ? 60 : 80}
                            activeIndex={activePieIndex}
                            activeShape={renderActiveShape}
                            onMouseEnter={(_, index) => setActivePieIndex(index)}
                            onMouseLeave={() => setActivePieIndex(undefined)}
                            strokeWidth={2}
                            stroke="hsl(var(--background))"
                          >
                            {tasksByStatus.map((entry) => (
                              <Cell key={entry.name} fill={getStatusColor(entry.name)} />
                            ))}
                          </Pie>
                          <Tooltip content={<PieTooltip />} />
                          <Legend
                            wrapperStyle={{ paddingTop: "16px" }}
                            formatter={(value: string) => (
                              <span className="text-xs text-muted-foreground ml-1 capitalize">{value}</span>
                            )}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex items-center justify-center h-full text-sm text-muted-foreground">No tasks yet</div>
                    )}
                  </div>
                </div>

                {/* Tasks created vs completed bar chart */}
                <div className={`group bg-card/80 border border-border/70 rounded-xl p-5 shadow-sm transition-all duration-200 hover:border-[hsl(217,91%,60%,0.3)] ${glowHover}`}>
                  <h3 className="text-sm font-semibold text-foreground mb-1">Created vs Completed</h3>
                  <p className="text-xs text-muted-foreground mb-4">Daily task throughput this week</p>
                  <div className="h-[220px] sm:h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailyData}>
                        <defs>
                          <linearGradient id="gradCreated" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_COLORS.primary} stopOpacity={1} />
                            <stop offset="100%" stopColor={CHART_COLORS.purple} stopOpacity={0.8} />
                          </linearGradient>
                          <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={1} />
                            <stop offset="100%" stopColor="hsl(160, 60%, 35%)" stopOpacity={0.8} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="label" tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} />
                        <YAxis tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} width={isMobile ? 28 : 40} />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted)/0.3)", radius: 6 }} />
                        <Bar dataKey="tasks_created" name="Created" fill="url(#gradCreated)" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="tasks_completed" name="Completed" fill="url(#gradCompleted)" radius={[6, 6, 0, 0]} />
                        <Legend
                          wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
                          formatter={(value: string) => <span className="text-xs text-muted-foreground ml-1">{value}</span>}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* Chat usage tab */}
            <TabsContent value="chat">
              <div className={`group bg-card/80 border border-border/70 rounded-xl p-5 shadow-sm transition-all duration-200 hover:border-[hsl(217,91%,60%,0.3)] ${glowHover}`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Chat Volume</h3>
                    <p className="text-xs text-muted-foreground">Messages sent per day</p>
                  </div>
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="h-[220px] sm:h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyData}>
                      <defs>
                        <linearGradient id="gradChat" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART_COLORS.primary} stopOpacity={1} />
                          <stop offset="100%" stopColor={CHART_COLORS.purple} stopOpacity={0.85} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} />
                      <YAxis tick={{ fontSize: isMobile ? 10 : 12, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} width={isMobile ? 28 : 40} />
                      <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted)/0.3)", radius: 6 }} />
                      <Bar dataKey="messages" name="Messages" fill="url(#gradChat)" radius={[6, 6, 0, 0]} />
                      <Legend
                        wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
                        formatter={(value: string) => <span className="text-xs text-muted-foreground ml-1">{value}</span>}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </TabsContent>
          </Tabs>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
