import { useState, useEffect, useCallback } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { CreateEventDialog } from "@/components/calendar/CreateEventDialog";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  CalendarIcon,
  Plus,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addWeeks,
  subWeeks,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  addDays,
} from "date-fns";

interface CalendarEvent {
  id: string;
  summary: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  description?: string;
  location?: string;
  colorId?: string;
}

type ViewMode = "week" | "month";

const EVENT_COLORS: Record<string, string> = {
  "1": "bg-[hsl(217,91%,60%)]/20 text-[hsl(217,91%,40%)] border-l-[hsl(217,91%,60%)]",
  "2": "bg-[hsl(142,71%,45%)]/20 text-[hsl(142,71%,30%)] border-l-[hsl(142,71%,45%)]",
  "3": "bg-[hsl(262,83%,58%)]/20 text-[hsl(262,83%,40%)] border-l-[hsl(262,83%,58%)]",
  "4": "bg-[hsl(38,92%,50%)]/20 text-[hsl(38,92%,35%)] border-l-[hsl(38,92%,50%)]",
  default:
    "bg-primary/10 text-primary border-l-primary dark:bg-primary/20",
};

function getEventColor(colorId?: string) {
  return EVENT_COLORS[colorId ?? ""] ?? EVENT_COLORS.default;
}

function getEventTime(event: CalendarEvent) {
  const dt = event.start.dateTime;
  if (dt) return format(parseISO(dt), "h:mm a");
  return "All day";
}

function getEventDate(event: CalendarEvent): Date {
  const raw = event.start.dateTime ?? event.start.date;
  return raw ? parseISO(raw) : new Date();
}

export default function CalendarPage() {
  const { user } = useAuth();
  const [view, setView] = useState<ViewMode>("month");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaultDate, setCreateDefaultDate] = useState<Date | undefined>();

  const fetchEvents = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    let timeMin: Date, timeMax: Date;
    if (view === "week") {
      timeMin = startOfWeek(currentDate, { weekStartsOn: 1 });
      timeMax = endOfWeek(currentDate, { weekStartsOn: 1 });
    } else {
      const ms = startOfMonth(currentDate);
      const me = endOfMonth(currentDate);
      timeMin = startOfWeek(ms, { weekStartsOn: 1 });
      timeMax = endOfWeek(me, { weekStartsOn: 1 });
    }

    try {
      const { data, error: fnError } = await supabase.functions.invoke(
        "gmail-api",
        {
          body: {
            action: "list_calendar_events",
            time_min: timeMin.toISOString(),
            time_max: timeMax.toISOString(),
            max_results: 200,
          },
        }
      );

      if (fnError) throw fnError;
      if (data?.error) {
        setError(typeof data.error === "string" ? data.error : data.error?.message ?? "Failed to load events");
        setEvents([]);
      } else {
        // Map the edge function response shape to our CalendarEvent interface
        const items = (data?.events ?? []).map((e: any) => ({
          id: e.id,
          summary: e.summary,
          start: typeof e.start === "string" ? (e.start.includes("T") ? { dateTime: e.start } : { date: e.start }) : e.start,
          end: typeof e.end === "string" ? (e.end.includes("T") ? { dateTime: e.end } : { date: e.end }) : e.end,
          description: e.description,
          location: e.location,
        }));
        setEvents(items);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to load calendar events");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [user, view, currentDate]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const navigate = (dir: "prev" | "next") => {
    if (view === "week") {
      setCurrentDate((d) => (dir === "prev" ? subWeeks(d, 1) : addWeeks(d, 1)));
    } else {
      setCurrentDate((d) => (dir === "prev" ? subMonths(d, 1) : addMonths(d, 1)));
    }
  };

  const goToday = () => setCurrentDate(new Date());

  // Build days array
  const days =
    view === "week"
      ? eachDayOfInterval({
          start: startOfWeek(currentDate, { weekStartsOn: 1 }),
          end: endOfWeek(currentDate, { weekStartsOn: 1 }),
        })
      : (() => {
          const ms = startOfMonth(currentDate);
          const me = endOfMonth(currentDate);
          return eachDayOfInterval({
            start: startOfWeek(ms, { weekStartsOn: 1 }),
            end: endOfWeek(me, { weekStartsOn: 1 }),
          });
        })();

  const eventsForDay = (day: Date) =>
    events.filter((e) => isSameDay(getEventDate(e), day));

  const headerLabel =
    view === "week"
      ? `${format(days[0], "MMM d")} – ${format(days[6], "MMM d, yyyy")}`
      : format(currentDate, "MMMM yyyy");

  return (
    <DashboardLayout title="Calendar" subtitle="Google Calendar events">
      <div className="flex flex-col gap-4 h-full">
        {/* Controls */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => navigate("prev")}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" className="text-xs sm:text-sm" onClick={goToday}>
              Today
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8 sm:h-9 sm:w-9" onClick={() => navigate("next")}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="text-sm sm:text-lg font-semibold text-foreground ml-1 sm:ml-2">{headerLabel}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="default" size="sm" className="text-xs sm:text-sm" onClick={() => { setCreateDefaultDate(undefined); setCreateOpen(true); }}>
              <Plus className="h-4 w-4 mr-1" /> <span className="hidden sm:inline">New Event</span><span className="sm:hidden">New</span>
            </Button>
            <div className="bg-muted rounded-lg p-0.5 flex">
              <Button
                variant={view === "week" ? "default" : "ghost"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setView("week")}
              >
                Week
              </Button>
              <Button
                variant={view === "month" ? "default" : "ghost"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setView("month")}
              >
                Month
              </Button>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 bg-destructive/10 text-destructive rounded-lg px-4 py-3 text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
            <Button variant="outline" size="sm" className="ml-auto" onClick={fetchEvents}>
              Retry
            </Button>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Calendar Grid */}
        {!loading && (
          <div className="flex-1 overflow-auto rounded-xl border bg-card">
            {/* Day headers */}
            <div className="grid grid-cols-7 border-b bg-muted/50">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
                <div
                  key={d}
                  className="py-2 text-center text-[10px] sm:text-xs font-medium text-muted-foreground"
                >
                  <span className="hidden sm:inline">{d}</span>
                  <span className="sm:hidden">{d.charAt(0)}</span>
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div
              className={cn(
                "grid grid-cols-7",
                view === "week" ? "grid-rows-1" : "auto-rows-fr"
              )}
            >
              {days.map((day) => {
                const dayEvents = eventsForDay(day);
                const inMonth = isSameMonth(day, currentDate);
                const today = isToday(day);

                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "border-b border-r p-1 sm:p-1.5 transition-colors cursor-pointer hover:bg-accent/30",
                      view === "week" ? "min-h-[200px] sm:min-h-[420px]" : "min-h-[60px] sm:min-h-[100px]",
                      !inMonth && view === "month" && "bg-muted/30",
                      today && "bg-primary/5"
                    )}
                    onClick={() => { setCreateDefaultDate(day); setCreateOpen(true); }}
                  >
                    <div
                      className={cn(
                        "text-xs font-medium mb-1 flex items-center justify-center w-6 h-6 rounded-full",
                        today
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground",
                        !inMonth && view === "month" && "text-muted-foreground"
                      )}
                    >
                      {format(day, "d")}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {dayEvents.slice(0, view === "week" ? 20 : 3).map((ev) => (
                        <div
                          key={ev.id}
                          className={cn(
                            "text-[10px] leading-tight px-1.5 py-0.5 rounded border-l-2 truncate cursor-default",
                            getEventColor(ev.colorId)
                          )}
                          title={`${ev.summary}\n${getEventTime(ev)}${ev.location ? `\n📍 ${ev.location}` : ""}`}
                        >
                          <span className="font-medium">{getEventTime(ev)}</span>{" "}
                          {ev.summary}
                        </div>
                      ))}
                      {dayEvents.length > (view === "week" ? 20 : 3) && (
                        <span className="text-[10px] text-muted-foreground px-1">
                          +{dayEvents.length - (view === "week" ? 20 : 3)} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      <CreateEventDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultDate={createDefaultDate}
        onCreated={fetchEvents}
      />
      </div>
    </DashboardLayout>
  );
}
