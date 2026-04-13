import { supabase } from "@/integrations/supabase/client";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

export type ChatMsg = { role: "user" | "assistant"; content: string };

export interface ToolUseEvent {
  tool: string;
  status: "calling" | "done";
  result?: string;
}

export async function streamChat({
  messages,
  conversationId,
  onDelta,
  onDone,
  onError,
  onToolUse,
}: {
  messages: ChatMsg[];
  conversationId: string;
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (err: string) => void;
  onToolUse?: (event: ToolUseEvent) => void;
}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    onError("Not authenticated. Please log in.");
    return;
  }

  const resp = await fetch(CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({
      messages,
      conversationId,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });

  if (resp.status === 429) { onError("Rate limit exceeded. Please try again later."); return; }
  if (resp.status === 402) { onError("AI credits exhausted. Please add credits."); return; }
  if (!resp.ok || !resp.body) {
    const text = await resp.text();
    onError(`Failed to connect to AI: ${text}`);
    return;
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let textBuffer = "";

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
      if (jsonStr === "[DONE]") {
        onDone();
        return;
      }

      try {
        const parsed = JSON.parse(jsonStr);

        // Handle error events
        if (parsed.error) {
          onError(parsed.error);
          return;
        }

        // Handle tool use events
        if (parsed.type === "tool_use" && onToolUse) {
          onToolUse({
            tool: parsed.tool,
            status: parsed.status,
            result: parsed.result,
          });
          continue;
        }

        // Handle regular content deltas
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) onDelta(content);
      } catch {
        textBuffer = line + "\n" + textBuffer;
        break;
      }
    }
  }

  onDone();
}
