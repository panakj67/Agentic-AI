import { useState, useRef, useEffect } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { TopBar } from "@/components/layout/TopBar";
import { Button } from "@/components/ui/button";
import { Send, Plus, MessageSquare, Sparkles, User, Loader2, Trash2, History, Wrench, CheckCircle2, ListTodo, Search, Bell, FileText, Pencil, Trash, TrendingUp, Newspaper, LayoutDashboard, BookOpen, Settings, Shield, Zap, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { streamChat, type ChatMsg, type ToolUseEvent } from "@/lib/chat-stream";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { Link, useLocation } from "react-router-dom";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  toolEvents?: ToolUseEvent[];
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

const TOOL_LABELS: Record<string, { label: string; icon: typeof Wrench }> = {
  create_task: { label: "Creating task", icon: ListTodo },
  list_tasks: { label: "Fetching tasks", icon: ListTodo },
  update_task: { label: "Updating task", icon: Pencil },
  delete_task: { label: "Deleting task", icon: Trash },
  search_knowledge_base: { label: "Searching knowledge base", icon: Search },
  list_documents: { label: "Listing documents", icon: FileText },
  create_notification: { label: "Creating notification", icon: Bell },
  schedule_reminder: { label: "Scheduling reminder", icon: Bell },
  list_reminders: { label: "Fetching reminders", icon: Bell },
  delete_reminder: { label: "Canceling reminder", icon: Trash },
  web_search: { label: "Searching the web", icon: Search },
  search_flights: { label: "Searching flights", icon: Search },
  create_automation: { label: "Creating automation", icon: ListTodo },
  list_automations: { label: "Fetching automations", icon: ListTodo },
  update_automation: { label: "Updating automation", icon: Pencil },
  delete_automation: { label: "Deleting automation", icon: Trash },
  list_calendar_events: { label: "Fetching calendar events", icon: Search },
  create_calendar_event: { label: "Creating calendar event", icon: ListTodo },
  update_calendar_event: { label: "Updating calendar event", icon: Pencil },
  delete_calendar_event: { label: "Deleting calendar event", icon: Trash },
  search_stock_price: { label: "Searching stock price", icon: TrendingUp },
  search_news: { label: "Searching news", icon: Newspaper },
};

function ToolIndicator({ event }: { event: ToolUseEvent }) {
  const info = TOOL_LABELS[event.tool] || { label: event.tool, icon: Wrench };
  const Icon = info.icon;
  const isDone = event.status === "done";

  return (
    <div className={cn(
      "flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg border",
      isDone
        ? "bg-accent/50 border-border text-muted-foreground"
        : "bg-primary/5 border-primary/20 text-primary animate-pulse"
    )}>
      {isDone ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
      ) : (
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
      )}
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="font-medium">{isDone ? info.label.replace(/ing/, "ed").replace(/ching/, "ched") : info.label}...</span>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      <div className="h-7 w-7 rounded-full gradient-agent flex items-center justify-center shrink-0">
        <Sparkles className="h-3.5 w-3.5 text-agent-blue-foreground" />
      </div>
      <div className="flex gap-1 ml-3">
        <div className="h-2 w-2 rounded-full bg-muted-foreground animate-pulse" />
        <div className="h-2 w-2 rounded-full bg-muted-foreground animate-pulse" style={{ animationDelay: "0.2s" }} />
        <div className="h-2 w-2 rounded-full bg-muted-foreground animate-pulse" style={{ animationDelay: "0.4s" }} />
      </div>
    </div>
  );
}

function ChatHistorySidebar({
  conversations,
  selectedConversation,
  loadingConvos,
  onSelect,
  onCreate,
  onDelete,
  showHeader = true,
}: {
  conversations: Conversation[];
  selectedConversation: string | null;
  loadingConvos: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => Promise<void>;
  showHeader?: boolean;
}) {
  const [deleteConvId, setDeleteConvId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteConv = async () => {
    if (!deleteConvId) return;
    setDeleting(true);
    try {
      await onDelete(deleteConvId);
      setDeleteConvId(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      {showHeader && (
        <div className="flex items-center justify-between p-3 border-b">
          <span className="text-sm font-medium text-foreground">History</span>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={onCreate}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 space-y-1 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.35)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/40 [&::-webkit-scrollbar-thumb]:hover:bg-border/60 [&::-webkit-scrollbar-track]:bg-transparent">
        {loadingConvos ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : conversations.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">No conversations yet</p>
        ) : (
          conversations.map((conv) => (
            <div key={conv.id} className="group flex items-center">
              <button
                onClick={() => onSelect(conv.id)}
                className={cn(
                  "flex-1 text-left px-3 py-2.5 rounded-lg transition-colors",
                  selectedConversation === conv.id
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="text-sm font-medium truncate block">{conv.title.length > 25 ? conv.title.slice(0, 25) + "…" : conv.title}</span>
                </div>
              </button>
              <button
                onClick={() => setDeleteConvId(conv.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-opacity"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))
        )}
      </div>
      <ConfirmDeleteDialog
        open={!!deleteConvId}
        title="Delete this chat?"
        description={
          deleteConvId
            ? <>You're about to delete{" "}<span className="font-semibold text-foreground/90">{(() => { const t = conversations.find(c => c.id === deleteConvId)?.title || ""; return t.length > 32 ? `${t.slice(0, 32)}…` : t; })()}</span>. This action is permanent and cannot be undone.</>
            : ""
        }
        confirmLabel="Delete Chat"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        busy={deleting}
        onCancel={() => setDeleteConvId(null)}
        onConfirm={handleDeleteConv}
      />
    </>
  );
}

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

function MobilePagesSidebar({ onNavigate }: { onNavigate: () => void }) {
  const location = useLocation();
  return (
    <div className="flex flex-col h-full">
      <nav className="flex-1 flex flex-col gap-1 p-3 overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.35)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/40 [&::-webkit-scrollbar-thumb]:hover:bg-border/60 [&::-webkit-scrollbar-track]:bg-transparent">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-col gap-1 p-3 border-t">
        {bottomItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [mobileSidebarTab, setMobileSidebarTab] = useState<"history" | "pages">("history");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingConvRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("conversations")
        .select("*")
        .order("updated_at", { ascending: false });
      setConversations(data || []);
      setLoadingConvos(false);
    };
    load();
  }, [user]);

  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }
    const load = async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", selectedConversation)
        .order("created_at", { ascending: true });
      setMessages((prev) => {
        const hasOptimistic = pendingConvRef.current === selectedConversation && prev.length > 0;
        const hasRemote = (data?.length ?? 0) > 0;
        if (hasOptimistic && !hasRemote) return prev;
        return (data as Message[]) || [];
      });
    };
    load();
  }, [selectedConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const createConversation = async () => {
    if (!user) return null;
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, title: "New Chat" })
      .select()
      .single();
    if (error) {
      toast.error("Failed to create conversation");
      return null;
    }
    setConversations((prev) => [data, ...prev]);
    setSelectedConversation(data.id);
    setMessages([]);
    return data.id;
  };

  const handleSend = async () => {
    if (!input.trim() || isTyping || !user) return;

    let convId = selectedConversation || pendingConvRef.current;
    if (!convId) {
      convId = await createConversation();
      if (!convId) return;
      pendingConvRef.current = convId;
    }

    const userContent = input.trim();
    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: userContent,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    const chatMessages: ChatMsg[] = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user" as const, content: userContent },
    ];

    let assistantContent = "";
    const assistantId = crypto.randomUUID();
    let currentToolEvents: ToolUseEvent[] = [];

    await streamChat({
      messages: chatMessages,
      conversationId: convId,
      onDelta: (chunk) => {
        assistantContent += chunk;
        setMessages((prev) => {
          const existing = prev.find((m) => m.id === assistantId);
          if (existing) {
            return prev.map((m) =>
              m.id === assistantId ? { ...m, content: assistantContent, toolEvents: [...currentToolEvents] } : m
            );
          }
          return [
            ...prev,
            { id: assistantId, role: "assistant", content: assistantContent, created_at: new Date().toISOString(), toolEvents: [...currentToolEvents] },
          ];
        });
      },
      onToolUse: (event) => {
        currentToolEvents = [...currentToolEvents.filter(e => !(e.tool === event.tool && e.status === "calling")), event];
        setMessages((prev) => {
          const existing = prev.find((m) => m.id === assistantId);
          if (existing) {
            return prev.map((m) =>
              m.id === assistantId ? { ...m, toolEvents: [...currentToolEvents] } : m
            );
          }
          return [
            ...prev,
            { id: assistantId, role: "assistant", content: "", created_at: new Date().toISOString(), toolEvents: [...currentToolEvents] },
          ];
        });
      },
      onDone: () => {
        setIsTyping(false);
        pendingConvRef.current = null;
        supabase
          .from("conversations")
          .select("*")
          .order("updated_at", { ascending: false })
          .then(({ data }) => data && setConversations(data));
      },
      onError: (err) => {
        setIsTyping(false);
        toast.error(err);
      },
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const deleteConversation = async (id: string) => {
    await supabase.from("conversations").delete().eq("id", id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (selectedConversation === id) {
      setSelectedConversation(null);
      setMessages([]);
    }
  };

  const handleSelectConversation = (id: string) => {
    setSelectedConversation(id);
    if (isMobile) setShowHistory(false);
  };

  return (
    <AppSidebar>
      <div className="flex flex-1 overflow-hidden relative">
        {/* Chat History - Desktop: fixed sidebar, Mobile: overlay */}
        {isMobile && showHistory && (
          <div className="fixed inset-0 z-30 bg-background/80 backdrop-blur-sm" onClick={() => setShowHistory(false)} />
        )}
        <div
          className={cn(
            "border-r bg-card flex flex-col shrink-0 transition-transform duration-200",
            isMobile
              ? cn("fixed inset-y-0 left-0 z-40 w-72", showHistory ? "translate-x-0" : "-translate-x-full")
              : "w-64"
          )}
        >
          {isMobile && (
            <div className="flex items-center justify-between p-3 border-b">
              <div className="flex items-center gap-1 rounded-lg bg-accent/40 p-1">
                <button
                  onClick={() => setMobileSidebarTab("history")}
                  className={cn(
                    "px-2.5 py-1 text-xs font-medium rounded-md transition-colors",
                    mobileSidebarTab === "history"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  History
                </button>
                <button
                  onClick={() => setMobileSidebarTab("pages")}
                  className={cn(
                    "px-2.5 py-1 text-xs font-medium rounded-md transition-colors",
                    mobileSidebarTab === "pages"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Pages
                </button>
              </div>
              {mobileSidebarTab === "history" && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground"
                  onClick={() => { createConversation(); setShowHistory(false); }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
          {isMobile ? (
            mobileSidebarTab === "history" ? (
              <ChatHistorySidebar
                conversations={conversations}
                selectedConversation={selectedConversation}
                loadingConvos={loadingConvos}
                onSelect={handleSelectConversation}
                onCreate={() => { createConversation(); setShowHistory(false); }}
                onDelete={deleteConversation}
                showHeader={false}
              />
            ) : (
              <MobilePagesSidebar onNavigate={() => setShowHistory(false)} />
            )
          ) : (
            <ChatHistorySidebar
              conversations={conversations}
              selectedConversation={selectedConversation}
              loadingConvos={loadingConvos}
              onSelect={handleSelectConversation}
              onCreate={() => { createConversation(); if (isMobile) setShowHistory(false); }}
              onDelete={deleteConversation}
            />
          )}
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col bg-background min-w-0">
          <TopBar
            title="Chat"
            subtitle={
              <span>
                AI Agent • <span className="text-emerald-400">Online</span>
              </span>
            }
            onMenuToggle={() => setShowHistory(!showHistory)}
          />

          {/* Messages */}
          <div className="flex-1 overflow-y-auto scrollbar-thin bg-background">
            <div className="max-w-3xl mx-auto py-4 sm:py-6 px-3 sm:px-4 space-y-4 sm:space-y-6">
              {messages.length === 0 && !isTyping && (
                <div className="text-center py-12 sm:py-20">
                  <div className="h-12 w-12 rounded-full gradient-agent flex items-center justify-center mx-auto mb-4">
                    <Sparkles className="h-6 w-6 text-agent-blue-foreground" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">How can I help you today?</h3>
                  <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                    I can create & manage tasks, search your knowledge base, set notifications, and chain multiple actions together — just ask.
                  </p>
                </div>
              )}
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn("flex gap-2 sm:gap-3 animate-fade-in", message.role === "user" && "flex-row-reverse")}
                >
                  {message.role === "assistant" ? (
                    <div className="h-7 w-7 rounded-full gradient-agent flex items-center justify-center shrink-0 mt-1">
                      <Sparkles className="h-3.5 w-3.5 text-agent-blue-foreground" />
                    </div>
                  ) : (
                    <div className="h-7 w-7 rounded-full bg-accent flex items-center justify-center shrink-0 mt-1">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[90%] sm:max-w-[85%]",
                      message.role === "user"
                        ? "rounded-2xl px-4 py-3 text-sm bg-primary text-primary-foreground"
                        : "py-1 text-foreground"
                    )}
                  >
                    {message.role === "assistant" ? (
                      <div className="space-y-2">
                        {/* Tool use indicators */}
                        {message.toolEvents && message.toolEvents.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-2">
                            {message.toolEvents.map((event, idx) => (
                              <ToolIndicator key={`${event.tool}-${idx}`} event={event} />
                            ))}
                          </div>
                        )}
                        {message.content && (
                          <div className="chat-prose max-w-none">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                table: ({ children }) => (
                                  <div className="overflow-x-auto rounded-lg border border-border my-3">
                                    <table>{children}</table>
                                  </div>
                                ),
                              }}
                            >
                              {message.content}
                            </ReactMarkdown>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    )}
                  </div>
                </div>
              ))}
              {isTyping && <TypingIndicator />}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input */}
          <div className="border-t bg-card p-3 sm:p-4">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-end gap-2 bg-background border rounded-xl p-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask your AI agent anything..."
                  className="flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none min-h-[40px] max-h-[120px] py-2 px-2"
                  rows={1}
                />
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isTyping}
                  size="icon"
                  className="h-9 w-9 rounded-lg shrink-0 gradient-agent text-agent-blue-foreground hover:opacity-90"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground text-center mt-2">
                AI Agent can make mistakes. Verify important information.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppSidebar>
  );
}
