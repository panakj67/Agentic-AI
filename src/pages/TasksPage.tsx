import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Play, Pause, CheckCircle2, AlertCircle, Clock, Plus, MoreHorizontal, Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

const statusConfig = {
  pending: { icon: Clock, color: "text-agent-amber", bg: "bg-agent-amber/10", label: "Pending" },
  running: { icon: Play, color: "text-agent-green", bg: "bg-agent-green/10", label: "Running" },
  completed: { icon: CheckCircle2, color: "text-agent-blue", bg: "bg-agent-blue/10", label: "Completed" },
  failed: { icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10", label: "Failed" },
  scheduled: { icon: Clock, color: "text-muted-foreground", bg: "bg-accent", label: "Scheduled" },
};

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("tasks").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setTasks(data || []);
      setLoading(false);
    });
  }, [user]);

  const createTask = async () => {
    if (!newTitle.trim() || !user) return;
    const { data, error } = await supabase
      .from("tasks")
      .insert({ user_id: user.id, title: newTitle.trim(), description: newDesc.trim() || null, priority: newPriority })
      .select()
      .single();
    if (error) { toast.error("Failed to create task"); return; }
    setTasks((prev) => [data, ...prev]);
    setNewTitle(""); setNewDesc(""); setShowCreate(false);
    toast.success("Task created");
  };

  const deleteTask = async (id: string) => {
    setDeleting(true);
    await supabase.from("tasks").delete().eq("id", id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setDeleting(false);
    setDeleteId(null);
    toast.success("Task deleted");
  };

  const updateStatus = async (id: string, status: string) => {
    await supabase.from("tasks").update({ status }).eq("id", id);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  };

  return (
    <DashboardLayout title="Tasks" subtitle="Manage automated workflows">
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-muted-foreground">{tasks.length} tasks</p>
        <Button variant="agent" size="sm" onClick={() => setShowCreate(!showCreate)}>
          <Plus className="h-4 w-4" /> New Task
        </Button>
      </div>

      {showCreate && (
        <div className="bg-card border rounded-xl p-4 mb-4 space-y-3 animate-fade-in">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Task title"
            className="w-full h-9 px-3 bg-background border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <textarea
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Description (optional)"
            className="w-full px-3 py-2 bg-background border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            rows={2}
          />
          <div className="flex gap-2">
            {["low", "medium", "high", "urgent"].map((p) => (
              <button
                key={p}
                onClick={() => setNewPriority(p)}
                className={cn("text-xs px-3 py-1.5 rounded-lg capitalize", newPriority === p ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50")}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="agent" size="sm" onClick={createTask}>Create</Button>
            <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground"><p>No tasks yet. Create one to get started.</p></div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const config = statusConfig[task.status as keyof typeof statusConfig] || statusConfig.pending;
            const StatusIcon = config.icon;
            return (
              <div key={task.id} className="bg-card border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 hover:border-muted-foreground/20 transition-colors animate-fade-in group">
                <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                  <div className={cn("h-9 w-9 rounded-lg flex items-center justify-center shrink-0", config.bg)}>
                    <StatusIcon className={cn("h-4 w-4", config.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{task.title}</p>
                    {task.description && <p className="text-xs text-muted-foreground mt-0.5 truncate">{task.description}</p>}
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-muted-foreground capitalize">{task.priority} priority</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2 pl-12 sm:pl-0">
                  <span className={cn("text-xs font-medium px-2 py-1 rounded-full", config.bg, config.color)}>
                    {config.label}
                  </span>
                  <div className="flex gap-1">
                    {task.status === "pending" && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => updateStatus(task.id, "completed")}>
                        <CheckCircle2 className="h-4 w-4 text-agent-green" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-8 w-8 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => setDeleteId(task.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDeleteDialog
        open={!!deleteId}
        title="Delete this task?"
        description={
          deleteId
            ? <>You're about to delete{" "}<span className="font-semibold text-foreground/90">{(() => { const t = tasks.find(tk => tk.id === deleteId)?.title || ""; return t.length > 32 ? `${t.slice(0, 32)}…` : t; })()}</span>. This action is permanent and cannot be undone.</>
            : ""
        }
        confirmLabel="Delete Task"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        busy={deleting}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => { if (deleteId) deleteTask(deleteId); }}
      />
    </DashboardLayout>
  );
}
