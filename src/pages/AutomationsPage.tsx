import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Plus, Zap, Clock, Play, Trash2, Loader2, History, ChevronRight, Terminal, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

interface ExecutionLog {
  tool_calls?: { name: string; args: Record<string, unknown>; result: string }[];
  final_result?: string;
  status?: "success" | "error";
  duration_ms?: number;
}

interface Automation {
  id: string;
  title: string;
  description: string | null;
  prompt: string;
  cron_expression: string;
  enabled: boolean;
  last_run: string | null;
  run_count: number;
  last_result: string | null;
  execution_log: ExecutionLog | null;
  created_at: string;
}

const CRON_PRESETS = [
  { label: "Every hour", value: "0 * * * *" },
  { label: "Every day at 9 AM UTC", value: "0 9 * * *" },
  { label: "Every Monday at 9 AM UTC", value: "0 9 * * 1" },
  { label: "Every weekday at 9 AM UTC", value: "0 9 * * 1,2,3,4,5" },
  { label: "Every Friday at 5 PM UTC", value: "0 17 * * 5" },
  { label: "1st of every month", value: "0 9 1 * *" },
  { label: "Custom", value: "custom" },
];

function cronToHuman(cron: string): string {
  const preset = CRON_PRESETS.find((p) => p.value === cron);
  if (preset) return preset.label;
  return `Cron: ${cron}`;
}

export default function AutomationsPage() {
  const { user } = useAuth();
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedAutomation, setSelectedAutomation] = useState<Automation | null>(null);
  const [deleteAutoId, setDeleteAutoId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [prompt, setPrompt] = useState("");
  const [cronPreset, setCronPreset] = useState("0 9 * * 1");
  const [customCron, setCustomCron] = useState("");

  useEffect(() => {
    if (!user) return;
    loadAutomations();
  }, [user]);

  const loadAutomations = async () => {
    const { data } = await supabase
      .from("automations")
      .select("*")
      .order("created_at", { ascending: false });
    setAutomations((data as unknown as Automation[]) || []);
    setLoading(false);
  };

  const handleCreate = async () => {
    if (!user || !title.trim() || !prompt.trim()) return;
    setSaving(true);
    const cronValue = cronPreset === "custom" ? customCron : cronPreset;
    const { error } = await supabase.from("automations").insert({
      user_id: user.id,
      title: title.trim(),
      description: description.trim() || null,
      prompt: prompt.trim(),
      cron_expression: cronValue,
    });
    if (error) { toast.error("Failed to create automation"); }
    else {
      toast.success("Automation created!");
      setTitle(""); setDescription(""); setPrompt(""); setCronPreset("0 9 * * 1"); setDialogOpen(false);
      loadAutomations();
    }
    setSaving(false);
  };

  const toggleEnabled = async (id: string, enabled: boolean) => {
    await supabase.from("automations").update({ enabled }).eq("id", id);
    setAutomations((prev) => prev.map((a) => (a.id === id ? { ...a, enabled } : a)));
    toast.success(enabled ? "Automation enabled" : "Automation paused");
  };

  const deleteAutomation = async (id: string) => {
    setDeleting(true);
    await supabase.from("automations").delete().eq("id", id);
    setAutomations((prev) => prev.filter((a) => a.id !== id));
    setDeleting(false);
    setDeleteAutoId(null);
    toast.success("Automation deleted");
  };

  const getStatusIcon = (log: ExecutionLog | null, lastResult: string | null) => {
    if (!lastResult && !log) return <AlertCircle className="h-4 w-4 text-muted-foreground" />;
    if (log?.status === "error" || lastResult?.startsWith("Error:")) return <XCircle className="h-4 w-4 text-destructive" />;
    return <CheckCircle2 className="h-4 w-4 text-agent-green" />;
  };

  const getStatusLabel = (log: ExecutionLog | null, lastResult: string | null) => {
    if (!lastResult && !log) return "Pending";
    if (log?.status === "error" || lastResult?.startsWith("Error:")) return "Failed";
    return "Success";
  };

  return (
    <DashboardLayout title="Automations" subtitle="Recurring scheduled workflows">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Set up recurring tasks that the AI agent executes on a schedule.
          </p>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2"><Plus className="h-4 w-4" /> New Automation</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader><DialogTitle>Create Automation</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label>Title</Label>
                  <Input placeholder="e.g. Weekly Email Summary" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Description (optional)</Label>
                  <Input placeholder="Brief description" value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>AI Prompt</Label>
                  <Textarea placeholder="e.g. Read my unread emails and create a summary notification" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} />
                  <p className="text-xs text-muted-foreground">This instruction will be sent to the AI agent on each run.</p>
                </div>
                <div className="space-y-2">
                  <Label>Schedule</Label>
                  <Select value={cronPreset} onValueChange={setCronPreset}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CRON_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {cronPreset === "custom" && (
                    <Input placeholder="* * * * * (min hour dom mon dow)" value={customCron} onChange={(e) => setCustomCron(e.target.value)} />
                  )}
                </div>
                <Button onClick={handleCreate} disabled={!title.trim() || !prompt.trim() || saving} className="w-full">
                  {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />} Create Automation
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : automations.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <Zap className="h-10 w-10 text-muted-foreground mb-3" />
              <h3 className="text-lg font-semibold text-foreground">No automations yet</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Create your first automation to have the AI agent run recurring tasks on a schedule.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {automations.map((auto) => (
              <Card
                key={auto.id}
                className="group hover:shadow-md hover:border-primary/20 transition-all duration-200 cursor-pointer"
                onClick={() => setSelectedAutomation(auto)}
              >
                <CardContent className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4 p-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-foreground truncate">{auto.title}</h3>
                      <Badge variant={auto.enabled ? "default" : "secondary"} className="shrink-0">
                        {auto.enabled ? "Active" : "Paused"}
                      </Badge>
                    </div>
                    {auto.description && (
                      <p className="text-sm text-muted-foreground mb-2">{auto.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{cronToHuman(auto.cron_expression)}</span>
                      <span className="flex items-center gap-1"><Play className="h-3 w-3" />{auto.run_count} runs</span>
                      {auto.last_run && (
                        <span className="flex items-center gap-1">
                          <History className="h-3 w-3" />
                          Last: {formatDistanceToNow(new Date(auto.last_run), { addSuffix: true })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start" onClick={(e) => e.stopPropagation()}>
                    <Switch checked={auto.enabled} onCheckedChange={(v) => toggleEnabled(auto.id, v)} />
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => setDeleteAutoId(auto.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Automation Detail Dialog */}
      <Dialog open={!!selectedAutomation} onOpenChange={(open) => !open && setSelectedAutomation(null)}>
        <DialogContent className="summary-dialog sm:max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-lg shadow-primary/20">
                <Zap className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-base">{selectedAutomation?.title}</DialogTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant={selectedAutomation?.enabled ? "default" : "secondary"} className="text-xs">
                    {selectedAutomation?.enabled ? "Active" : "Paused"}
                  </Badge>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {selectedAutomation && cronToHuman(selectedAutomation.cron_expression)}
                  </span>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-4 pr-1 scrollbar-thin">
            {/* Prompt */}
            <div className="rounded-lg border bg-accent/30 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="h-4 w-4 text-primary" />
                <h4 className="text-sm font-semibold text-foreground">Prompt</h4>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{selectedAutomation?.prompt}</p>
            </div>

            {/* Execution Info */}
            {selectedAutomation?.last_run && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Status</p>
                  <div className="flex items-center gap-1.5">
                    {getStatusIcon(selectedAutomation.execution_log, selectedAutomation.last_result)}
                    <span className="text-sm font-medium text-foreground">{getStatusLabel(selectedAutomation.execution_log, selectedAutomation.last_result)}</span>
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Last Run</p>
                  <p className="text-sm font-medium text-foreground">
                    {format(new Date(selectedAutomation.last_run), "MMM d, yyyy HH:mm")}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Total Runs</p>
                  <p className="text-sm font-medium text-foreground">{selectedAutomation.run_count}</p>
                </div>
              </div>
            )}

            {/* Tool Calls */}
            {selectedAutomation?.execution_log?.tool_calls && selectedAutomation.execution_log.tool_calls.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Zap className="h-4 w-4 text-primary" /> Tool Calls
                </h4>
                <div className="space-y-2">
                  {selectedAutomation.execution_log.tool_calls.map((tc, i) => (
                    <div key={i} className="rounded-lg border bg-card p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline" className="text-[10px] font-mono">{tc.name}</Badge>
                        {tc.result.includes('"success":true') || tc.result.includes('"success": true') ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-agent-green" />
                        ) : tc.result.includes('"error"') ? (
                          <XCircle className="h-3.5 w-3.5 text-destructive" />
                        ) : null}
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <div className="font-mono bg-accent/50 rounded px-2 py-1 overflow-x-auto">
                          <span className="text-primary/80">Args:</span> {JSON.stringify(tc.args, null, 0)}
                        </div>
                        <div className="font-mono bg-accent/50 rounded px-2 py-1 overflow-x-auto">
                          <span className="text-agent-green/80">Result:</span> {(() => {
                            try { return JSON.stringify(JSON.parse(tc.result), null, 0); } catch { return tc.result; }
                          })()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Execution Result */}
            {selectedAutomation?.last_result && (
              <div className="rounded-lg border p-4">
                <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-agent-green" /> Execution Result
                </h4>
                <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground [&>p]:my-1 [&_strong]:text-foreground [&>ul]:my-1 [&>ol]:my-1">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedAutomation.last_result}</ReactMarkdown>
                </div>
              </div>
            )}

            {!selectedAutomation?.last_run && (
              <div className="text-center py-8 text-muted-foreground">
                <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">This automation hasn't run yet.</p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setSelectedAutomation(null)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDeleteDialog
        open={!!deleteAutoId}
        title="Delete this automation?"
        description={
          deleteAutoId
            ? <>You're about to delete{" "}<span className="font-semibold text-foreground/90">{(() => { const t = automations.find(a => a.id === deleteAutoId)?.title || ""; return t.length > 32 ? `${t.slice(0, 32)}…` : t; })()}</span>. This action is permanent and cannot be undone.</>
            : ""
        }
        confirmLabel="Delete Automation"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        busy={deleting}
        onCancel={() => setDeleteAutoId(null)}
        onConfirm={() => { if (deleteAutoId) deleteAutomation(deleteAutoId); }}
      />
    </DashboardLayout>
  );
}
