import { useState, useRef, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Send, Sparkles, User, Loader2, FileText, ChevronUp, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface QAMessage {
  role: "user" | "assistant";
  content: string;
  id?: string;
}

interface DocumentQADialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: { id: string; name: string; file_type: string; status: string } | null;
}

const QA_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/document-qa`;
const PAGE_SIZE = 5;

export function DocumentQADialog({ open, onOpenChange, document }: DocumentQADialogProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<QAMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load initial messages
  useEffect(() => {
    if (!open || !document) return;
    setMessages([]);
    setInput("");
    setInitialLoad(true);
    setHasMore(false);

    (async () => {
      const { data, count } = await (supabase as any)
        .from("document_messages")
        .select("*", { count: "exact" })
        .eq("document_id", document.id)
        .order("created_at", { ascending: false })
        .range(0, PAGE_SIZE - 1);

      if (data && data.length > 0) {
        const sorted = data.reverse().map((m: any) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
          id: m.id,
        }));
        setMessages(sorted);
        setHasMore((count || 0) > PAGE_SIZE);
      }
      setInitialLoad(false);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
        inputRef.current?.focus();
      }, 100);
    })();
  }, [open, document?.id]);

  const loadMore = useCallback(async () => {
    if (!document || loadingHistory || !hasMore) return;
    setLoadingHistory(true);
    const container = scrollContainerRef.current;
    const prevHeight = container?.scrollHeight || 0;

    const { data, count } = await (supabase as any)
      .from("document_messages")
      .select("*", { count: "exact" })
      .eq("document_id", document.id)
      .order("created_at", { ascending: false })
      .range(messages.length, messages.length + PAGE_SIZE - 1);

    if (data && data.length > 0) {
      const older = data.reverse().map((m: any) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
        id: m.id,
      }));
      setMessages((prev) => [...older, ...prev]);
      setHasMore((count || 0) > messages.length + data.length);
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevHeight;
        }
      });
    } else {
      setHasMore(false);
    }
    setLoadingHistory(false);
  }, [document?.id, messages.length, loadingHistory, hasMore]);

  // Scroll to bottom on new messages
  const shouldScrollRef = useRef(false);
  useEffect(() => {
    if (shouldScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      shouldScrollRef.current = false;
    }
  }, [messages]);

  const saveMessage = async (msg: QAMessage) => {
    if (!document || !user) return;
    await (supabase as any).from("document_messages").insert({
      document_id: document.id,
      user_id: user.id,
      role: msg.role,
      content: msg.content,
    });
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading || !document) return;

    const userContent = input.trim();
    const userMsg: QAMessage = { role: "user", content: userContent };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);
    shouldScrollRef.current = true;

    saveMessage(userMsg);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Not authenticated");

      const contextMessages = newMessages.slice(-10);

      const resp = await fetch(QA_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          documentId: document.id,
          messages: contextMessages,
        }),
      });

      if (resp.status === 429) { throw new Error("Rate limit exceeded. Try again later."); }
      if (resp.status === 402) { throw new Error("AI credits exhausted."); }
      if (!resp.ok || !resp.body) {
        const text = await resp.text();
        try {
          const parsed = JSON.parse(text);
          throw new Error(parsed.error || "Failed to get response");
        } catch {
          throw new Error("Failed to get response");
        }
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";
      let assistantContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);

          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              assistantContent += content;
              shouldScrollRef.current = true;
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last?.role === "assistant" && !last.id) {
                  return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantContent } : m));
                }
                return [...prev, { role: "assistant", content: assistantContent }];
              });
            }
          } catch {
            textBuffer = line + "\n" + textBuffer;
            break;
          }
        }
      }

      if (assistantContent) {
        saveMessage({ role: "assistant", content: assistantContent });
      }
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : "Something went wrong";
      setMessages((prev) => [...prev, { role: "assistant", content: `❌ ${errorMsg}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClearHistory = async () => {
    if (!document) return;
    setClearing(true);
    await (supabase as any).from("document_messages").delete().eq("document_id", document.id);
    setMessages([]);
    setHasMore(false);
    setClearing(false);
    setShowClearConfirm(false);
  };

  const [analyzing, setAnalyzing] = useState(false);
  const [docStatus, setDocStatus] = useState(document?.status);

  useEffect(() => {
    setDocStatus(document?.status);
  }, [document?.status]);

  useEffect(() => {
    if (!open || !document || docStatus === "analyzed" || analyzing) return;
    if (docStatus === "processing") {
      const interval = setInterval(async () => {
        const { data } = await supabase.from("documents").select("status").eq("id", document.id).single();
        if (data?.status === "analyzed") {
          setDocStatus("analyzed");
          clearInterval(interval);
        }
      }, 3000);
      return () => clearInterval(interval);
    }
    if (docStatus === "ready") {
      setAnalyzing(true);
      setDocStatus("processing");
      (async () => {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session) return;
          const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-text`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({ documentId: document.id }),
          });
          if (resp.ok) {
            setDocStatus("analyzed");
          } else {
            setDocStatus("ready");
          }
        } catch {
          setDocStatus("ready");
        } finally {
          setAnalyzing(false);
        }
      })();
    }
  }, [open, document?.id, docStatus, analyzing]);

  const notAnalyzed = docStatus !== "analyzed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-4 py-3 border-b shrink-0">
          <div className="flex items-center justify-between pr-8">
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" />
              Chat with: {document?.name}
            </DialogTitle>
            <div className="flex items-center gap-2 mb-2">
                {messages.length > 0 && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-destructive hover:text-destructive h-7 px-2"
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Clear history
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Clear chat history?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will permanently delete all messages in this conversation. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
                          onClick={async () => {
                            if (!document) return;
                            await (supabase as any).from("document_messages").delete().eq("document_id", document.id);
                            setMessages([]);
                            setHasMore(false);
                          }}
                        >
                          Clear history
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>  
          </div>
        </DialogHeader>

        {notAnalyzed ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3" />
              <p className="text-sm">Analyzing document...</p>
              <p className="text-xs mt-1">This may take a moment for PDF files.</p>
            </div>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-4 [scrollbar-width:thin] [scrollbar-color:rgba(148,163,184,0.35)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/40 [&::-webkit-scrollbar-thumb]:hover:bg-border/60 [&::-webkit-scrollbar-track]:bg-transparent"
            >
              {hasMore && (
                <div className="flex justify-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground"
                    onClick={loadMore}
                    disabled={loadingHistory}
                  >
                    {loadingHistory ? (
                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    ) : (
                      <ChevronUp className="h-3 w-3 mr-1" />
                    )}
                    Load earlier messages
                  </Button>
                </div>
              )}
              {initialLoad ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-8">
                  <Sparkles className="h-8 w-8 text-primary mx-auto mb-3" />
                  <p className="text-sm font-medium text-foreground">Ask anything about this document</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Summarize, extract data, find specific information...
                  </p>
                </div>
              ) : null}
              {messages.map((msg, i) => (
                <div key={msg.id || `msg-${i}`} className={cn("flex gap-2", msg.role === "user" && "flex-row-reverse")}>
                  {msg.role === "assistant" ? (
                    <div className="h-6 w-6 rounded-full gradient-agent flex items-center justify-center shrink-0 mt-1">
                      <Sparkles className="h-3 w-3 text-agent-blue-foreground" />
                    </div>
                  ) : (
                    <div className="h-6 w-6 rounded-full bg-accent flex items-center justify-center shrink-0 mt-1">
                      <User className="h-3 w-3 text-muted-foreground" />
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[85%]",
                      msg.role === "user"
                        ? "rounded-2xl px-3 py-2 text-sm bg-primary text-primary-foreground"
                        : "text-sm text-foreground"
                    )}
                  >
                    {msg.role === "assistant" ? (
                      <div className="chat-prose max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && messages[messages.length - 1]?.role === "user" && (
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full gradient-agent flex items-center justify-center shrink-0">
                    <Sparkles className="h-3 w-3 text-agent-blue-foreground" />
                  </div>
                  <div className="flex gap-1 ml-1">
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse" />
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse" style={{ animationDelay: "0.2s" }} />
                    <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse" style={{ animationDelay: "0.4s" }} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="border-t px-4 py-3 shrink-0">
              
              <div className="flex items-end gap-2 bg-background border rounded-xl p-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about this document..."
                  className="flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none min-h-[36px] max-h-[100px] py-2 px-2"
                  rows={1}
                />
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isLoading}
                  size="icon"
                  className="h-8 w-8 rounded-lg shrink-0 gradient-agent text-agent-blue-foreground hover:opacity-90"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
