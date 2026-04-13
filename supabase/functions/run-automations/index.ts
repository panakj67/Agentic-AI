import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const automationTools = [
  {
    type: "function",
    function: {
      name: "send_gmail",
      description: "Send an email via the user's connected Gmail account.",
      parameters: {
        type: "object",
        properties: {
          to: { type: "string", description: "Recipient email address" },
          subject: { type: "string", description: "Email subject line" },
          body: { type: "string", description: "Email body text" },
        },
        required: ["to", "subject", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_gmail",
      description: "Read the user's Gmail inbox emails.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Gmail search query. Default: 'in:inbox'" },
          max_results: { type: "number", description: "Max emails to return (default 5)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_notification",
      description: "Create a notification for the user.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Notification title" },
          message: { type: "string", description: "Notification message" },
          type: { type: "string", enum: ["info", "warning", "success", "error"] },
        },
        required: ["title", "message"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a new task for the user.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Task title" },
          description: { type: "string", description: "Task description" },
          priority: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: ["title"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the internet for current information.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query" },
          max_results: { type: "number", description: "Max results (default 5)" },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
];

async function executeAutomationTool(
  toolName: string,
  args: Record<string, unknown>,
  userId: string,
  adminClient: ReturnType<typeof createClient>
): Promise<string> {
  try {
    switch (toolName) {
      case "send_gmail": {
        const { data: tokenRow, error } = await adminClient
          .from("gmail_tokens").select("*").eq("user_id", userId).single();
        if (error || !tokenRow) return JSON.stringify({ error: "Gmail not connected." });

        let accessToken = tokenRow.access_token;
        if (new Date(tokenRow.expires_at).getTime() < Date.now() + 60000) {
          const refreshResp = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
              client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
              refresh_token: tokenRow.refresh_token,
              grant_type: "refresh_token",
            }),
          });
          if (!refreshResp.ok) {
            await adminClient.from("gmail_tokens").delete().eq("user_id", userId);
            return JSON.stringify({ error: "Gmail token expired. Please reconnect Gmail." });
          }
          const newTokens = await refreshResp.json();
          accessToken = newTokens.access_token;
          await adminClient.from("gmail_tokens").update({
            access_token: newTokens.access_token,
            expires_at: new Date(Date.now() + (newTokens.expires_in || 3600) * 1000).toISOString(),
          }).eq("user_id", userId);
        }

        const { to, subject, body } = args as Record<string, string>;
        const htmlBody = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f6f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f9fc;padding:40px 20px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
<tr><td style="background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);padding:30px 40px;">
<h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:600;">${subject}</h1>
</td></tr>
<tr><td style="padding:32px 40px;color:#374151;font-size:15px;line-height:1.7;">
${body.split('\n').map((line: string) => line.trim() ? `<p style="margin:0 0 14px 0;">${line}</p>` : '').join('\n')}
</td></tr>
<tr><td style="padding:20px 40px 30px;border-top:1px solid #e5e7eb;">
<p style="margin:0;color:#9ca3af;font-size:12px;">This email was sent automatically by your AI assistant.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

        const parts = [`To: ${to}`, `Subject: ${subject}`, "Content-Type: text/html; charset=utf-8", "MIME-Version: 1.0", "", htmlBody];
        const raw = btoa(unescape(encodeURIComponent(parts.join("\r\n")))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        const sendResp = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ raw }),
        });
        if (!sendResp.ok) {
          const errText = await sendResp.text();
          return JSON.stringify({ error: `Gmail send failed [${sendResp.status}]: ${errText}` });
        }
        const sendData = await sendResp.json();
        return JSON.stringify({ success: true, messageId: sendData.id });
      }

      case "read_gmail": {
        const { data: tokenRow, error } = await adminClient
          .from("gmail_tokens").select("*").eq("user_id", userId).single();
        if (error || !tokenRow) return JSON.stringify({ error: "Gmail not connected." });

        let accessToken = tokenRow.access_token;
        if (new Date(tokenRow.expires_at).getTime() < Date.now() + 60000) {
          const refreshResp = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
              client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
              refresh_token: tokenRow.refresh_token,
              grant_type: "refresh_token",
            }),
          });
          if (!refreshResp.ok) return JSON.stringify({ error: "Gmail token refresh failed." });
          const newTokens = await refreshResp.json();
          accessToken = newTokens.access_token;
          await adminClient.from("gmail_tokens").update({
            access_token: newTokens.access_token,
            expires_at: new Date(Date.now() + (newTokens.expires_in || 3600) * 1000).toISOString(),
          }).eq("user_id", userId);
        }

        const maxResults = (args.max_results as number) || 5;
        const q = (args.query as string) || "in:inbox";
        const gmailHeaders = { Authorization: `Bearer ${accessToken}` };
        const listResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(q)}`,
          { headers: gmailHeaders }
        );
        if (!listResp.ok) return JSON.stringify({ error: `Gmail API error [${listResp.status}]` });
        const listData = await listResp.json();
        const emails = [];
        for (const msg of (listData.messages || []).slice(0, maxResults)) {
          const msgResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            { headers: gmailHeaders }
          );
          if (!msgResp.ok) continue;
          const msgData = await msgResp.json();
          const hdrs = msgData.payload?.headers || [];
          emails.push({
            id: msgData.id, snippet: msgData.snippet,
            subject: hdrs.find((h: any) => h.name === "Subject")?.value || "(no subject)",
            from: hdrs.find((h: any) => h.name === "From")?.value || "",
          });
        }
        return JSON.stringify({ emails, total: listData.resultSizeEstimate || 0 });
      }

      case "create_notification": {
        const { error } = await adminClient.from("notifications").insert({
          user_id: userId, title: args.title as string,
          message: args.message as string, type: (args.type as string) || "info",
        });
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true });
      }

      case "create_task": {
        const { data, error } = await adminClient.from("tasks").insert({
          user_id: userId, title: args.title as string,
          description: (args.description as string) || null,
          priority: (args.priority as string) || "medium", status: "pending",
        }).select().single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, task: data });
      }

      case "web_search": {
        const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY");
        if (!TAVILY_API_KEY) return JSON.stringify({ error: "TAVILY_API_KEY not configured" });
        const searchResp = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: TAVILY_API_KEY, query: args.query as string,
            max_results: (args.max_results as number) || 5, include_answer: true,
          }),
        });
        if (!searchResp.ok) return JSON.stringify({ error: `Search failed [${searchResp.status}]` });
        const searchData = await searchResp.json();
        return JSON.stringify({
          answer: searchData.answer || null,
          results: (searchData.results || []).slice(0, 5).map((r: any) => ({
            title: r.title, url: r.url, snippet: r.content?.substring(0, 200),
          })),
        });
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${toolName}` });
    }
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "Tool execution failed" });
  }
}

function cronMatches(cronExpr: string, date: Date): boolean {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const [minExpr, hourExpr, domExpr, monExpr, dowExpr] = parts;
  const minute = date.getUTCMinutes();
  const hour = date.getUTCHours();
  const dayOfMonth = date.getUTCDate();
  const month = date.getUTCMonth() + 1;
  const dayOfWeek = date.getUTCDay();

  function matches(expr: string, value: number): boolean {
    if (expr === "*") return true;
    if (expr.startsWith("*/")) {
      const step = parseInt(expr.slice(2));
      return !isNaN(step) && step > 0 && value % step === 0;
    }
    const vals = expr.split(",").map((v) => parseInt(v.trim()));
    return vals.includes(value);
  }

  return matches(minExpr, minute) && matches(hourExpr, hour) && matches(domExpr, dayOfMonth) && matches(monExpr, month) && matches(dowExpr, dayOfWeek);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceKey);
    const now = new Date();

    const { data: automations, error } = await adminClient
      .from("automations").select("*").eq("enabled", true);

    if (error) {
      console.error("Failed to fetch automations:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!automations || automations.length === 0) {
      return new Response(JSON.stringify({ message: "No automations to run", ran: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let ranCount = 0;

    for (const auto of automations) {
      if (!cronMatches(auto.cron_expression, now)) continue;
      if (auto.last_run) {
        const lastRun = new Date(auto.last_run);
        if (now.getTime() - lastRun.getTime() < 120000) continue;
      }

      console.log(`Running automation: ${auto.title} (${auto.id})`);
      const startTime = Date.now();
      const toolCallLog: { name: string; args: Record<string, unknown>; result: string }[] = [];

      try {
        const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
        if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

        let chatMessages: { role: string; content?: string; tool_calls?: any[]; tool_call_id?: string }[] = [
          {
            role: "system",
            content: `You are an AI automation agent executing a scheduled task. The user has configured this automation: "${auto.title}". Execute the following instruction using the available tools. You MUST use the tools to perform actions — do not just describe what you would do, actually call the tools.

IMPORTANT EMAIL FORMATTING RULES:
When sending emails via send_gmail, write the body as a well-structured professional email:
- Start with a proper greeting (e.g., "Hi", "Hello", "Dear [Name]")
- Write clear, well-organized paragraphs
- Use line breaks between sections
- End with a proper sign-off (e.g., "Best regards", "Kind regards")
- Keep the tone professional and friendly
- Do NOT use markdown formatting — write plain text paragraphs separated by blank lines

Be thorough but concise.`,
          },
          { role: "user", content: auto.prompt },
        ];

        let resultSummary = "";
        const MAX_TOOL_ROUNDS = 5;

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "google/gemini-3-flash-preview",
              messages: chatMessages,
              tools: automationTools,
            }),
          });

          if (!aiResponse.ok) {
            resultSummary = `AI error: ${aiResponse.status}`;
            await aiResponse.text();
            break;
          }

          const aiData = await aiResponse.json();
          const choice = aiData.choices?.[0];
          if (!choice) { resultSummary = "No AI response"; break; }

          const message = choice.message;

          if (message.tool_calls && message.tool_calls.length > 0) {
            chatMessages.push({ role: "assistant", content: message.content || "", tool_calls: message.tool_calls });

            for (const toolCall of message.tool_calls) {
              const fnName = toolCall.function.name;
              let fnArgs: Record<string, unknown> = {};
              try { fnArgs = JSON.parse(toolCall.function.arguments || "{}"); } catch { fnArgs = {}; }

              console.log(`  Tool call: ${fnName}(${JSON.stringify(fnArgs)})`);
              const toolResult = await executeAutomationTool(fnName, fnArgs, auto.user_id, adminClient);
              console.log(`  Tool result: ${toolResult.substring(0, 200)}`);

              // Log tool call for execution_log
              toolCallLog.push({ name: fnName, args: fnArgs, result: toolResult });

              chatMessages.push({ role: "tool", content: toolResult, tool_call_id: toolCall.id });
            }
            continue;
          }

          resultSummary = message.content || "Completed successfully";
          break;
        }

        if (!resultSummary) resultSummary = "Automation completed (max tool rounds reached)";

        const durationMs = Date.now() - startTime;
        const hasError = resultSummary.startsWith("AI error") || resultSummary.startsWith("Error") ||
          toolCallLog.some(tc => tc.result.includes('"error"'));

        const executionLog = {
          tool_calls: toolCallLog,
          final_result: resultSummary,
          status: hasError ? "error" : "success",
          duration_ms: durationMs,
        };

        await adminClient.from("automations").update({
          last_run: now.toISOString(),
          run_count: auto.run_count + 1,
          last_result: resultSummary.substring(0, 1000),
          execution_log: executionLog,
        }).eq("id", auto.id);

        await adminClient.from("notifications").insert({
          user_id: auto.user_id,
          title: `🔄 Automation: ${auto.title}`,
          message: resultSummary.substring(0, 500),
          type: hasError ? "error" : "info",
        });

        ranCount++;
      } catch (e) {
        console.error(`Automation ${auto.id} failed:`, e);
        const errMsg = e instanceof Error ? e.message : "Unknown error";
        const durationMs = Date.now() - startTime;
        await adminClient.from("automations").update({
          last_run: now.toISOString(),
          last_result: `Error: ${errMsg}`,
          execution_log: { tool_calls: toolCallLog, final_result: `Error: ${errMsg}`, status: "error", duration_ms: durationMs },
        }).eq("id", auto.id);
      }
    }

    return new Response(
      JSON.stringify({ message: `Processed automations`, ran: ranCount, total: automations.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("run-automations error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
