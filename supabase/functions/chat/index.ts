import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Tool definitions for the AI model
const tools = [
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a new task for the user. Use when they ask to add, create, or schedule a task/todo/reminder.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Task title" },
          description: { type: "string", description: "Optional task description" },
          priority: { type: "string", enum: ["low", "medium", "high"], description: "Task priority" },
          status: { type: "string", enum: ["pending", "in_progress", "completed"], description: "Initial status" },
        },
        required: ["title"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_tasks",
      description: "List the user's existing tasks. Use when they ask about their tasks, todos, or what they need to do.",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["pending", "in_progress", "completed"], description: "Filter by status" },
          limit: { type: "number", description: "Max results (default 10)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description: "Update an existing task's status, priority, title, or description. Use when the user wants to mark a task done, change priority, etc.",
      parameters: {
        type: "object",
        properties: {
          task_id: { type: "string", description: "UUID of the task to update" },
          title: { type: "string", description: "New title" },
          description: { type: "string", description: "New description" },
          status: { type: "string", enum: ["pending", "in_progress", "completed"] },
          priority: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: ["task_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description: "Delete a task. Use when the user wants to remove a task.",
      parameters: {
        type: "object",
        properties: {
          task_id: { type: "string", description: "UUID of the task to delete" },
        },
        required: ["task_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_knowledge_base",
      description: "Search the user's uploaded documents/knowledge base. Use when they ask questions that might be answered by their documents.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query" },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_documents",
      description: "List the user's uploaded documents. Use when they ask what documents they have.",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Max results (default 10)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_notification",
      description: "Create a notification/reminder for the user.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Notification title" },
          message: { type: "string", description: "Notification message" },
          type: { type: "string", enum: ["info", "warning", "success", "error"], description: "Notification type" },
        },
        required: ["title", "message"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the internet for current information. Use when the user asks about recent events, facts, news, or anything that requires up-to-date web data.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "The search query" },
          max_results: { type: "number", description: "Max results to return (default 5)" },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "schedule_reminder",
      description: "Schedule a time-based reminder for the user. The reminder will be delivered as a notification at the specified time. Use when the user asks to be reminded about something at a specific time or after a delay (e.g. 'remind me in 30 minutes', 'remind me tomorrow at 9am').",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Reminder title" },
          message: { type: "string", description: "Reminder message/details" },
          remind_at: { type: "string", description: "ISO 8601 datetime string for when to deliver the reminder (e.g. '2025-03-15T09:00:00Z'). Calculate relative times from the current time." },
        },
        required: ["title", "remind_at"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_reminders",
      description: "List the user's upcoming/pending reminders. Use when they ask about their scheduled reminders.",
      parameters: {
        type: "object",
        properties: {
          include_delivered: { type: "boolean", description: "Include already delivered reminders (default false)" },
          limit: { type: "number", description: "Max results (default 10)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_reminder",
      description: "Cancel/delete a scheduled reminder.",
      parameters: {
        type: "object",
        properties: {
          reminder_id: { type: "string", description: "UUID of the reminder to delete" },
        },
        required: ["reminder_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_gmail",
      description: "Read the user's Gmail inbox emails. Use when they ask to check email, read emails, or see recent messages. Requires Gmail to be connected.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Gmail search query (e.g. 'in:inbox', 'from:someone@email.com', 'is:unread'). Default: 'in:inbox'" },
          max_results: { type: "number", description: "Max emails to return (default 5)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_email_body",
      description: "Read the full body of a specific email by its message ID. Use after read_gmail to get the full content of an email.",
      parameters: {
        type: "object",
        properties: {
          message_id: { type: "string", description: "The Gmail message ID" },
        },
        required: ["message_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_gmail",
      description: "Send an email via the user's connected Gmail account. Use when they ask to send, compose, or write an email.",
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
      name: "reply_gmail",
      description: "Reply to a specific email. Use when the user wants to reply to an email they received. Requires the message_id and thread_id from a previous read_gmail or read_email_body call.",
      parameters: {
        type: "object",
        properties: {
          message_id: { type: "string", description: "The Gmail message ID to reply to" },
          thread_id: { type: "string", description: "The thread ID of the email" },
          to: { type: "string", description: "Recipient email (usually the sender of the original email)" },
          subject: { type: "string", description: "Reply subject (usually 'Re: original subject')" },
          body: { type: "string", description: "Reply body text" },
        },
        required: ["message_id", "thread_id", "to", "subject", "body"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_gmail_connection",
      description: "Check if the user's Gmail account is connected. Use when they ask about Gmail or before attempting Gmail operations.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_calendar_events",
      description: "List upcoming events from the user's Google Calendar. Requires Google account to be connected (same as Gmail). Use when the user asks about their schedule, meetings, or calendar.",
      parameters: {
        type: "object",
        properties: {
          time_min: { type: "string", description: "ISO 8601 start time filter (default: now)" },
          time_max: { type: "string", description: "ISO 8601 end time filter (default: 7 days from now)" },
          max_results: { type: "number", description: "Max events to return (default 10)" },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_calendar_event",
      description: "Create a new Google Calendar event. Use when the user asks to schedule a meeting, add a calendar event, or block time.",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string", description: "Event title" },
          description: { type: "string", description: "Event description" },
          start_datetime: { type: "string", description: "ISO 8601 start datetime (e.g. '2025-03-15T10:00:00')" },
          end_datetime: { type: "string", description: "ISO 8601 end datetime (e.g. '2025-03-15T11:00:00')" },
          location: { type: "string", description: "Event location" },
          attendees: { type: "array", items: { type: "string" }, description: "List of attendee email addresses" },
          timezone: { type: "string", description: "Timezone (default: Asia/Kolkata)" },
          all_day: { type: "boolean", description: "Whether this is an all-day event" },
          start_date: { type: "string", description: "Start date for all-day events (YYYY-MM-DD)" },
          end_date: { type: "string", description: "End date for all-day events (YYYY-MM-DD)" },
        },
        required: ["summary"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_calendar_event",
      description: "Update an existing Google Calendar event (change time, title, description, etc).",
      parameters: {
        type: "object",
        properties: {
          event_id: { type: "string", description: "Google Calendar event ID" },
          summary: { type: "string", description: "New title" },
          description: { type: "string", description: "New description" },
          start_datetime: { type: "string", description: "New start datetime (ISO 8601)" },
          end_datetime: { type: "string", description: "New end datetime (ISO 8601)" },
          location: { type: "string", description: "New location" },
          timezone: { type: "string", description: "Timezone (default: Asia/Kolkata)" },
        },
        required: ["event_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_calendar_event",
      description: "Delete/cancel a Google Calendar event.",
      parameters: {
        type: "object",
        properties: {
          event_id: { type: "string", description: "Google Calendar event ID to delete" },
        },
        required: ["event_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_automation",
      description: "Create a recurring automation/scheduled workflow. Use when the user wants something to run automatically on a schedule (e.g. 'every Monday summarize my emails', 'check tasks daily').",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Automation title" },
          description: { type: "string", description: "Brief description" },
          prompt: { type: "string", description: "The AI prompt/instruction to execute on each run" },
          cron_expression: { type: "string", description: "Cron expression (minute hour day-of-month month day-of-week). Examples: '0 9 * * 1' = every Monday 9AM UTC, '0 9 * * *' = daily 9AM UTC, '0 */6 * * *' = every 6 hours" },
        },
        required: ["title", "prompt", "cron_expression"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_automations",
      description: "List the user's recurring automations. Use when they ask about their automations or scheduled workflows.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_automation",
      description: "Update an existing automation (enable/disable, change schedule, etc).",
      parameters: {
        type: "object",
        properties: {
          automation_id: { type: "string", description: "UUID of the automation" },
          title: { type: "string", description: "New title" },
          prompt: { type: "string", description: "New prompt" },
          cron_expression: { type: "string", description: "New cron expression" },
          enabled: { type: "boolean", description: "Enable or disable" },
        },
        required: ["automation_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_automation",
      description: "Delete a recurring automation.",
      parameters: {
        type: "object",
        properties: {
          automation_id: { type: "string", description: "UUID of the automation to delete" },
        },
        required: ["automation_id"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_flights",
      description: "Search for real-time flight information using AviationStack. Use when the user asks to find flights, check flight status, or look up routes between cities. Returns live flight data including airlines, prices, schedules, and status.",
      parameters: {
        type: "object",
        properties: {
          dep_iata: { type: "string", description: "Departure airport IATA code (e.g. 'DEL' for Delhi, 'GOI' for Goa, 'BOM' for Mumbai)" },
          arr_iata: { type: "string", description: "Arrival airport IATA code" },
          flight_date: { type: "string", description: "Flight date in YYYY-MM-DD format (optional)" },
          airline_iata: { type: "string", description: "Filter by airline IATA code (optional, e.g. '6E' for IndiGo, 'SG' for SpiceJet)" },
          flight_status: { type: "string", enum: ["scheduled", "active", "landed", "cancelled", "incident", "diverted"], description: "Filter by flight status (optional)" },
        },
        required: ["dep_iata", "arr_iata"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_stock_price",
      description: "Search for a stock's current price and trading data using Yahoo Finance. Use when the user asks about stock prices, market data, or share prices for a specific company/ticker symbol. Supports Indian stocks (e.g. TCS.NS, INFY.NS) and global stocks (AAPL, TSLA).",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string", description: "Stock ticker symbol (e.g. AAPL, TSLA, GOOGL, MSFT)" },
        },
        required: ["symbol"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_news",
      description: "Search for latest news articles via RSS feeds (Google News, BBC, TechCrunch, etc). Use when the user asks about news, current events, or wants to find articles on a topic. No API key needed.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query for news (e.g. 'AI', 'crypto', 'Tesla')" },
          category: { type: "string", enum: ["business", "technology", "science", "health", "sports", "entertainment"], description: "News category for top headlines (optional, use instead of query for broad categories)" },
        },
        additionalProperties: false,
      },
    },
  },
];
// Helper to call Gmail API directly (using stored tokens)
async function callGmailApi(
  action: string,
  params: Record<string, unknown>,
  userId: string,
  adminClient: any
): Promise<string> {
  try {
    const { data: tokenRow, error } = await adminClient
      .from("gmail_tokens")
      .select("*")
      .eq("user_id", userId)
      .single();

    if (error || !tokenRow) return JSON.stringify({ error: "Gmail not connected. Please connect your Gmail account first from Settings." });

    let accessToken = tokenRow.access_token;

    // Refresh if expired
    if (new Date(tokenRow.expires_at).getTime() < Date.now() + 60000) {
      const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
      const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
      const refreshResp = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          refresh_token: tokenRow.refresh_token,
          grant_type: "refresh_token",
        }),
      });
      if (!refreshResp.ok) {
        await adminClient.from("gmail_tokens").delete().eq("user_id", userId);
        return JSON.stringify({ error: "Gmail token expired. Please reconnect Gmail from Settings." });
      }
      const newTokens = await refreshResp.json();
      accessToken = newTokens.access_token;
      await adminClient.from("gmail_tokens").update({
        access_token: newTokens.access_token,
        expires_at: new Date(Date.now() + (newTokens.expires_in || 3600) * 1000).toISOString(),
      }).eq("user_id", userId);
    }

    const gmailHeaders = { Authorization: `Bearer ${accessToken}` };

    switch (action) {
      case "read_emails": {
        const maxResults = (params.max_results as number) || 5;
        const q = (params.query as string) || "in:inbox";
        const listResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(q)}`,
          { headers: gmailHeaders }
        );
        if (!listResp.ok) return JSON.stringify({ error: `Gmail API error [${listResp.status}]: ${await listResp.text()}` });
        const listData = await listResp.json();
        const emails = [];
        for (const msg of (listData.messages || []).slice(0, maxResults)) {
          const msgResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
            { headers: gmailHeaders }
          );
          if (!msgResp.ok) continue;
          const msgData = await msgResp.json();
          const hdrs = msgData.payload?.headers || [];
          emails.push({
            id: msgData.id,
            threadId: msgData.threadId,
            snippet: msgData.snippet,
            subject: hdrs.find((h: any) => h.name === "Subject")?.value || "(no subject)",
            from: hdrs.find((h: any) => h.name === "From")?.value || "",
            to: hdrs.find((h: any) => h.name === "To")?.value || "",
            date: hdrs.find((h: any) => h.name === "Date")?.value || "",
          });
        }
        return JSON.stringify({ emails, total: listData.resultSizeEstimate || 0 });
      }
      case "read_email_body": {
        const msgResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${params.message_id}?format=full`,
          { headers: gmailHeaders }
        );
        if (!msgResp.ok) return JSON.stringify({ error: `Gmail API error [${msgResp.status}]` });
        const msgData = await msgResp.json();
        const hdrs = msgData.payload?.headers || [];
        function extractBody(part: any): string {
          if (part.mimeType === "text/plain" && part.body?.data) {
            return atob(part.body.data.replace(/-/g, "+").replace(/_/g, "/"));
          }
          if (part.parts) { for (const p of part.parts) { const r = extractBody(p); if (r) return r; } }
          return "";
        }
        return JSON.stringify({
          id: msgData.id, threadId: msgData.threadId,
          subject: hdrs.find((h: any) => h.name === "Subject")?.value || "",
          from: hdrs.find((h: any) => h.name === "From")?.value || "",
          body: extractBody(msgData.payload) || msgData.snippet || "",
        });
      }
      case "send_email": {
        const { to, subject, body, in_reply_to, thread_id } = params as Record<string, string>;
        const parts = [`To: ${to}`, `Subject: ${subject}`, "Content-Type: text/plain; charset=utf-8", "MIME-Version: 1.0"];
        if (in_reply_to) { parts.push(`In-Reply-To: ${in_reply_to}`, `References: ${in_reply_to}`); }
        parts.push("", body);
        const raw = btoa(parts.join("\r\n")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        const sendBody: any = { raw };
        if (thread_id) sendBody.threadId = thread_id;
        const sendResp = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: { ...gmailHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(sendBody),
        });
        if (!sendResp.ok) return JSON.stringify({ error: `Gmail send failed [${sendResp.status}]: ${await sendResp.text()}` });
        const sendData = await sendResp.json();
        return JSON.stringify({ success: true, messageId: sendData.id });
      }
      case "list_calendar_events": {
        const timeMin = (params.time_min as string) || new Date().toISOString();
        const timeMax = (params.time_max as string) || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const maxResults = (params.max_results as number) || 10;
        const calResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=${maxResults}&singleEvents=true&orderBy=startTime`,
          { headers: gmailHeaders }
        );
        if (!calResp.ok) return JSON.stringify({ error: `Calendar API error [${calResp.status}]: ${await calResp.text()}` });
        const calData = await calResp.json();
        const events = (calData.items || []).map((e: any) => ({
          id: e.id, summary: e.summary || "(no title)", description: e.description || "",
          start: e.start?.dateTime || e.start?.date || "", end: e.end?.dateTime || e.end?.date || "",
          location: e.location || "", htmlLink: e.htmlLink || "",
        }));
        return JSON.stringify({ events, total: events.length });
      }
      case "create_calendar_event": {
        const eventBody: any = {
          summary: params.summary,
          description: (params.description as string) || "",
          start: params.all_day
            ? { date: params.start_date }
            : { dateTime: params.start_datetime, timeZone: (params.timezone as string) || "Asia/Kolkata" },
          end: params.all_day
            ? { date: (params.end_date as string) || (params.start_date as string) }
            : { dateTime: params.end_datetime, timeZone: (params.timezone as string) || "Asia/Kolkata" },
        };
        if (params.location) eventBody.location = params.location;
        if (params.attendees) eventBody.attendees = (params.attendees as string[]).map((email: string) => ({ email }));
        const createResp = await fetch(
          "https://www.googleapis.com/calendar/v3/calendars/primary/events",
          { method: "POST", headers: { ...gmailHeaders, "Content-Type": "application/json" }, body: JSON.stringify(eventBody) }
        );
        if (!createResp.ok) return JSON.stringify({ error: `Calendar create failed [${createResp.status}]: ${await createResp.text()}` });
        const created = await createResp.json();
        return JSON.stringify({ success: true, event: { id: created.id, summary: created.summary, start: created.start, end: created.end, htmlLink: created.htmlLink } });
      }
      case "update_calendar_event": {
        const patchBody: any = {};
        if (params.summary) patchBody.summary = params.summary;
        if (params.description !== undefined) patchBody.description = params.description;
        if (params.start_datetime) patchBody.start = { dateTime: params.start_datetime, timeZone: (params.timezone as string) || "Asia/Kolkata" };
        if (params.end_datetime) patchBody.end = { dateTime: params.end_datetime, timeZone: (params.timezone as string) || "Asia/Kolkata" };
        if (params.location) patchBody.location = params.location;
        const patchResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${params.event_id}`,
          { method: "PATCH", headers: { ...gmailHeaders, "Content-Type": "application/json" }, body: JSON.stringify(patchBody) }
        );
        if (!patchResp.ok) return JSON.stringify({ error: `Calendar update failed [${patchResp.status}]: ${await patchResp.text()}` });
        const updated = await patchResp.json();
        return JSON.stringify({ success: true, event: { id: updated.id, summary: updated.summary, start: updated.start, end: updated.end } });
      }
      case "delete_calendar_event": {
        const delResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${params.event_id}`,
          { method: "DELETE", headers: gmailHeaders }
        );
        if (!delResp.ok && delResp.status !== 410) return JSON.stringify({ error: `Calendar delete failed [${delResp.status}]: ${await delResp.text()}` });
        return JSON.stringify({ success: true, deleted: params.event_id });
      }
      default:
        return JSON.stringify({ error: `Unknown action: ${action}` });
    }
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "Gmail API call failed" });
  }
}

async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
  userId: string,
  adminClient: any
): Promise<string> {
  try {
    switch (toolName) {
      case "create_task": {
        const { data, error } = await adminClient
          .from("tasks")
          .insert({
            user_id: userId,
            title: args.title as string,
            description: (args.description as string) || null,
            priority: (args.priority as string) || "medium",
            status: (args.status as string) || "pending",
          })
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, task: data });
      }

      case "list_tasks": {
        let query = adminClient
          .from("tasks")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit((args.limit as number) || 10);
        if (args.status) query = query.eq("status", args.status as string);
        const { data, error } = await query;
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ tasks: data });
      }

      case "update_task": {
        const updates: Record<string, unknown> = {};
        if (args.title) updates.title = args.title;
        if (args.description) updates.description = args.description;
        if (args.status) updates.status = args.status;
        if (args.priority) updates.priority = args.priority;
        const { data, error } = await adminClient
          .from("tasks")
          .update(updates)
          .eq("id", args.task_id as string)
          .eq("user_id", userId)
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, task: data });
      }

      case "delete_task": {
        const { error } = await adminClient
          .from("tasks")
          .delete()
          .eq("id", args.task_id as string)
          .eq("user_id", userId);
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, deleted: args.task_id });
      }

      case "search_knowledge_base": {
        const searchQuery = (args.query as string).toLowerCase();
        const { data, error } = await adminClient
          .from("documents")
          .select("id, name, content, file_type, created_at")
          .eq("user_id", userId)
          .eq("status", "ready");
        if (error) return JSON.stringify({ error: error.message });
        // Simple text search across document content and names
        const results = (data || [])
          .filter(
            (doc) =>
              doc.name.toLowerCase().includes(searchQuery) ||
              (doc.content && doc.content.toLowerCase().includes(searchQuery))
          )
          .slice(0, 5)
          .map((doc) => ({
            id: doc.id,
            name: doc.name,
            file_type: doc.file_type,
            snippet: doc.content
              ? doc.content.substring(0, 500)
              : "No content extracted",
          }));
        return JSON.stringify({ results, total_found: results.length });
      }

      case "list_documents": {
        const { data, error } = await adminClient
          .from("documents")
          .select("id, name, file_type, file_size, status, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit((args.limit as number) || 10);
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ documents: data });
      }

      case "create_notification": {
        const { data, error } = await adminClient
          .from("notifications")
          .insert({
            user_id: userId,
            title: args.title as string,
            message: args.message as string,
            type: (args.type as string) || "info",
          })
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, notification: data });
      }

      case "web_search": {
        const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY");
        if (!TAVILY_API_KEY) return JSON.stringify({ error: "TAVILY_API_KEY not configured" });
        const searchResp = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: TAVILY_API_KEY,
            query: args.query as string,
            max_results: (args.max_results as number) || 5,
            include_answer: true,
          }),
        });
        if (!searchResp.ok) {
          const errText = await searchResp.text();
          return JSON.stringify({ error: `Tavily search failed [${searchResp.status}]: ${errText}` });
        }
        const searchData = await searchResp.json();
        const results = (searchData.results || []).map((r: { title: string; url: string; content: string }) => ({
          title: r.title,
          url: r.url,
          snippet: r.content?.substring(0, 300),
        }));
        return JSON.stringify({
          answer: searchData.answer || null,
          results,
          total_found: results.length,
        });
      }

      case "schedule_reminder": {
        const { data, error } = await adminClient
          .from("reminders")
          .insert({
            user_id: userId,
            title: args.title as string,
            message: (args.message as string) || null,
            remind_at: args.remind_at as string,
          })
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, reminder: data });
      }

      case "list_reminders": {
        let query = adminClient
          .from("reminders")
          .select("*")
          .eq("user_id", userId)
          .order("remind_at", { ascending: true })
          .limit((args.limit as number) || 10);
        if (!args.include_delivered) query = query.eq("delivered", false);
        const { data, error } = await query;
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ reminders: data });
      }

      case "delete_reminder": {
        const { error } = await adminClient
          .from("reminders")
          .delete()
          .eq("id", args.reminder_id as string)
          .eq("user_id", userId);
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, deleted: args.reminder_id });
      }

      case "read_gmail": {
        return await callGmailApi("read_emails", { query: (args.query as string) || "in:inbox", max_results: (args.max_results as number) || 5 }, userId, adminClient);
      }

      case "read_email_body": {
        return await callGmailApi("read_email_body", { message_id: args.message_id as string }, userId, adminClient);
      }

      case "send_gmail": {
        return await callGmailApi("send_email", { to: args.to as string, subject: args.subject as string, body: args.body as string }, userId, adminClient);
      }

      case "reply_gmail": {
        return await callGmailApi("send_email", {
          to: args.to as string,
          subject: args.subject as string,
          body: args.body as string,
          in_reply_to: args.message_id as string,
          thread_id: args.thread_id as string,
        }, userId, adminClient);
      }

      case "check_gmail_connection": {
        const { data: tokenRow } = await adminClient
          .from("gmail_tokens")
          .select("email")
          .eq("user_id", userId)
          .single();
        return JSON.stringify({ connected: !!tokenRow, email: tokenRow?.email || null });
      }

      case "list_calendar_events": {
        return await callGmailApi("list_calendar_events", args, userId, adminClient);
      }

      case "create_calendar_event": {
        return await callGmailApi("create_calendar_event", args, userId, adminClient);
      }

      case "update_calendar_event": {
        return await callGmailApi("update_calendar_event", args, userId, adminClient);
      }

      case "delete_calendar_event": {
        return await callGmailApi("delete_calendar_event", args, userId, adminClient);
      }

      case "create_automation": {
        const { data, error } = await adminClient
          .from("automations")
          .insert({
            user_id: userId,
            title: args.title as string,
            description: (args.description as string) || null,
            prompt: args.prompt as string,
            cron_expression: args.cron_expression as string,
          })
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, automation: data });
      }

      case "list_automations": {
        const { data, error } = await adminClient
          .from("automations")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ automations: data });
      }

      case "update_automation": {
        const updates: Record<string, unknown> = {};
        if (args.title) updates.title = args.title;
        if (args.prompt) updates.prompt = args.prompt;
        if (args.cron_expression) updates.cron_expression = args.cron_expression;
        if (typeof args.enabled === "boolean") updates.enabled = args.enabled;
        const { data, error } = await adminClient
          .from("automations")
          .update(updates)
          .eq("id", args.automation_id as string)
          .eq("user_id", userId)
          .select()
          .single();
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, automation: data });
      }

      case "delete_automation": {
        const { error } = await adminClient
          .from("automations")
          .delete()
          .eq("id", args.automation_id as string)
          .eq("user_id", userId);
        if (error) return JSON.stringify({ error: error.message });
        return JSON.stringify({ success: true, deleted: args.automation_id });
      }

      case "search_flights": {
        const AVIATIONSTACK_API_KEY = Deno.env.get("AVIATIONSTACK_API_KEY");
        if (!AVIATIONSTACK_API_KEY) return JSON.stringify({ error: "AVIATIONSTACK_API_KEY not configured" });

        const params = new URLSearchParams({
          access_key: AVIATIONSTACK_API_KEY,
          dep_iata: args.dep_iata as string,
          arr_iata: args.arr_iata as string,
        });
        if (args.flight_date) params.set("flight_date", args.flight_date as string);
        if (args.airline_iata) params.set("airline_iata", args.airline_iata as string);
        if (args.flight_status) params.set("flight_status", args.flight_status as string);

        const flightResp = await fetch(`http://api.aviationstack.com/v1/flights?${params.toString()}`);
        if (!flightResp.ok) {
          const errText = await flightResp.text();
          return JSON.stringify({ error: `AviationStack API error [${flightResp.status}]: ${errText}` });
        }
        const flightData = await flightResp.json();
        if (flightData.error) {
          return JSON.stringify({ error: `AviationStack error: ${flightData.error.message || JSON.stringify(flightData.error)}` });
        }
        const flights = (flightData.data || []).slice(0, 15).map((f: any) => ({
          airline: f.airline?.name || "Unknown",
          airline_iata: f.airline?.iata || "",
          flight_number: f.flight?.iata || f.flight?.number || "",
          departure_airport: f.departure?.airport || "",
          departure_iata: f.departure?.iata || "",
          departure_time: f.departure?.scheduled || "",
          departure_terminal: f.departure?.terminal || "",
          arrival_airport: f.arrival?.airport || "",
          arrival_iata: f.arrival?.iata || "",
          arrival_time: f.arrival?.scheduled || "",
          arrival_terminal: f.arrival?.terminal || "",
          flight_status: f.flight_status || "",
          flight_date: f.flight_date || "",
        }));
        return JSON.stringify({
          flights,
          total: flightData.pagination?.total || flights.length,
          note: "Data from AviationStack. Prices may not be available via this API — use web_search for pricing.",
        });
      }

      case "search_stock_price": {
        const symbol = (args.symbol as string).toUpperCase();
        const chartUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d&includePrePost=false`;
        const resp = await fetch(chartUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } });
        const data = await resp.json();
        const chartResult = data?.chart?.result?.[0];
        if (!chartResult) return JSON.stringify({ error: `No stock data found for symbol "${symbol}"` });
        const meta = chartResult.meta;
        const indicators = chartResult.indicators?.quote?.[0];
        const price = meta.regularMarketPrice ?? indicators?.close?.[indicators.close.length - 1];
        const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
        const open = indicators?.open?.[0] ?? price;
        const high = indicators?.high?.[0] ?? price;
        const low = indicators?.low?.[0] ?? price;
        if (price == null || isNaN(price)) return JSON.stringify({ error: `No valid data for "${symbol}"` });
        const change = price - prevClose;
        const changePercent = prevClose !== 0 ? ((change / prevClose) * 100) : 0;
        const currency = (meta.currency || 'USD').toUpperCase();
        let conversionRate = 1;
        if (currency !== 'INR') {
          try {
            const fxResp = await fetch(`https://api.exchangerate-api.com/v4/latest/${currency}`);
            const fxData = await fxResp.json();
            if (fxData?.rates?.INR) conversionRate = fxData.rates.INR;
            else conversionRate = 83.5;
          } catch { conversionRate = currency === 'USD' ? 83.5 : 1; }
        }
        return JSON.stringify({
          symbol: meta.symbol || symbol,
          name: meta.shortName || meta.longName || '',
          currency: "INR",
          price: `₹${(price * conversionRate).toFixed(2)}`,
          open: `₹${(open * conversionRate).toFixed(2)}`,
          high: `₹${(high * conversionRate).toFixed(2)}`,
          low: `₹${(low * conversionRate).toFixed(2)}`,
          previous_close: `₹${(prevClose * conversionRate).toFixed(2)}`,
          change: `₹${(change * conversionRate).toFixed(2)}`,
          change_percent: `${changePercent.toFixed(2)}%`,
          exchange: meta.exchangeName || meta.exchange || '',
        });
      }

      case "search_news": {
        // Use RSS feed aggregation - no API key needed
        let feedUrl: string;
        if (args.category) {
          const categoryFeeds: Record<string, string> = {
            technology: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGRqTVhZU0FtVnVHZ0pWVXlnQVAB",
            business: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtVnVHZ0pWVXlnQVAB",
            science: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp0Y1RjU0FtVnVHZ0pWVXlnQVAB",
            health: "https://news.google.com/rss/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNR3QwTlRFU0FtVnVLQUFQAQ",
            sports: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp1ZEdvU0FtVnVHZ0pWVXlnQVAB",
            entertainment: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNREpxYW5RU0FtVnVHZ0pWVXlnQVAB",
          };
          feedUrl = categoryFeeds[args.category as string] || "https://news.google.com/rss";
        } else {
          const q = (args.query as string) || "technology";
          feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en&gl=US&ceid=US:en`;
        }
        const resp = await fetch(feedUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsBot/1.0)' } });
        const xml = await resp.text();
        const articles: { title: string; source: string; description: string; url: string; published_at: string }[] = [];
        // Simple XML parsing for RSS items
        const itemRegex = /<item>([\s\S]*?)<\/item>/g;
        let match;
        while ((match = itemRegex.exec(xml)) !== null && articles.length < 10) {
          const itemXml = match[1];
          const title = itemXml.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")?.trim() || "";
          const link = itemXml.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() || "";
          const pubDate = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim() || "";
          const sourceName = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")?.trim() || "Google News";
          const desc = itemXml.match(/<description>([\s\S]*?)<\/description>/)?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")?.replace(/<[^>]*>/g, "")?.trim() || "";
          if (title) articles.push({ title, source: sourceName, description: desc.substring(0, 200), url: link, published_at: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString() });
        }
        return JSON.stringify({ articles, total: articles.length });
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${toolName}` });
    }
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "Tool execution failed" });
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Get user from auth
    const supabaseClient = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader || "" } },
    });
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { messages, conversationId, timezone } = await req.json();
    const userTimezone = timezone || "Asia/Kolkata";
    const adminClient = createClient(supabaseUrl, serviceKey);

    // Store user message
    const lastUserMsg = messages[messages.length - 1];
    if (lastUserMsg?.role === "user") {
      await adminClient.from("messages").insert({
        conversation_id: conversationId,
        role: "user",
        content: lastUserMsg.content,
      });

      const { data: msgCount } = await adminClient
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId);

      if (!msgCount || msgCount.length <= 1) {
        const title = lastUserMsg.content.slice(0, 60) + (lastUserMsg.content.length > 60 ? "..." : "");
        await adminClient.from("conversations").update({ title }).eq("id", conversationId);
      }
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const nowUTC = new Date();
    let localTimeString: string;
    try {
      localTimeString = nowUTC.toLocaleString("en-US", { timeZone: userTimezone, dateStyle: "full", timeStyle: "long" });
    } catch {
      localTimeString = nowUTC.toLocaleString("en-US", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "long" });
    }

    const systemPrompt = `You are an intelligent AI Agent assistant with access to tools. You can:
- Create, list, update, and delete tasks for the user
- Search the user's knowledge base documents
- List uploaded documents
- Create notifications/reminders
- Search the web for current information using web_search
- Schedule time-based reminders using schedule_reminder (delivered as notifications when due)
- List and cancel upcoming reminders
- **Gmail Integration**: Read emails, send emails, and reply to emails via the user's connected Gmail account
- **Automations**: Create, list, update, enable/disable, and delete recurring scheduled workflows. Use create_automation when the user wants something to happen automatically on a schedule. Cron expressions are in UTC.
- **Google Calendar**: List upcoming events, create new events, update existing events, and delete events. Uses the same Google connection as Gmail. When creating events, always include both start and end datetimes. Default timezone is ${userTimezone}.

Current UTC time: ${nowUTC.toISOString()}
Current local time (${userTimezone}): ${localTimeString}
The user's timezone is ${userTimezone}. Always display times to the user in their local timezone.

When the user asks you to do something actionable (create a task, find a document, etc.), USE the appropriate tool. You can chain multiple tools in sequence to accomplish complex requests.

When the user asks to be reminded about something at a specific time, use schedule_reminder. Calculate the remind_at time as an ISO 8601 UTC datetime based on their timezone (${userTimezone}). For example "remind me in 30 minutes" means adding 30 minutes to the current UTC time. Convert local times to UTC using the user's timezone offset.
IMPORTANT: Do NOT write any text before calling the tool. First call the tool, THEN after the tool succeeds, write a complete confirmation like: "✅ Done! I've set a reminder for **4:20 PM IST** to check your email. You'll get a popup notification when it's time."

When the user asks about current events, news, facts, prices, weather, or anything requiring up-to-date information, use the web_search tool. After getting results, synthesize the information into a clear answer with source links.

**Travel & Flight Searches**: When the user asks to find flights, hotels, or travel deals:
1. FIRST use the search_flights tool with appropriate IATA codes (e.g. DEL for Delhi, GOI for Goa, BOM for Mumbai, BLR for Bangalore, CCU for Kolkata, MAA for Chennai, HYD for Hyderabad, JAI for Jaipur) to get real-time flight schedules and status
2. ALSO perform web_search calls with different queries to find pricing and deals (e.g. "cheapest flight Delhi to Goa April 2026", "Delhi Goa flight deals MakeMyTrip")
3. Combine AviationStack real-time data with web search pricing into a comprehensive summary
4. Present results in a clear markdown table format showing: Flight#, Airline, Departure, Arrival, Status, and Price (if available from web search)
5. After presenting results, PROACTIVELY offer to set up a recurring price monitoring automation using create_automation. Suggest a daily automation that searches for the same route and notifies the user via create_notification if prices drop below the cheapest found price
6. If the user agrees to price monitoring, create an automation with an appropriate prompt like "Search for flights from [origin] to [destination] for [dates]. If any price is below ₹[threshold], create a notification alerting the user about the price drop with flight details and booking link."

**Gmail**: When the user asks to read, send, or reply to emails:
1. First check if Gmail is connected using check_gmail_connection
2. If not connected, tell the user to connect Gmail from the Settings page
3. To read emails, use read_gmail. To see full content, use read_email_body with the message ID
4. To send an email, use send_gmail with to, subject, and body
5. To reply, use reply_gmail with the original message_id, thread_id, sender as "to", "Re: subject", and the reply body
6. Always confirm what you did after sending/replying

After using tools, summarize what you did clearly. Format responses with markdown when helpful. Be conversational but professional.

IMPORTANT: When chaining operations, think step-by-step. For example, if asked "create 3 tasks for my project plan", call create_task 3 times. If asked "show my tasks and mark the first one done", first list tasks, then update the appropriate one.`;

    // Build the conversation messages for the AI
    const aiMessages = [
      { role: "system", content: systemPrompt },
      ...messages.map((m: { role: string; content: string }) => ({
        role: m.role,
        content: m.content,
      })),
    ];

    // Set up streaming response
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    // Helper to send SSE data
    const sendSSE = async (data: string) => {
      await writer.write(encoder.encode(`data: ${data}\n\n`));
    };

    // Helper to send a tool-use indicator to the client
    const sendToolIndicator = async (toolName: string, status: "calling" | "done", result?: string) => {
      await sendSSE(JSON.stringify({
        type: "tool_use",
        tool: toolName,
        status,
        result: result || undefined,
      }));
    };

    // Agentic loop runs in the background
    (async () => {
      let loopMessages = [...aiMessages];
      let fullAssistantContent = "";
      const MAX_ITERATIONS = 8;

      try {
        for (let i = 0; i < MAX_ITERATIONS; i++) {
          // Call AI with tools
          const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${LOVABLE_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-3-flash-preview",
              messages: loopMessages,
              tools,
              stream: true,
            }),
          });

          if (!aiResponse.ok) {
            const status = aiResponse.status;
            if (status === 429) {
              await sendSSE(JSON.stringify({ error: "Rate limit exceeded" }));
              break;
            }
            if (status === 402) {
              await sendSSE(JSON.stringify({ error: "Payment required" }));
              break;
            }
            throw new Error(`AI gateway error: ${status}`);
          }

          // Parse streaming response - collect content and tool calls
          const reader = aiResponse.body!.getReader();
          const decoder = new TextDecoder();
          let iterationContent = "";
          let toolCalls: Array<{ id: string; function: { name: string; arguments: string } }> = [];
          let finishReason = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split("\n");
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data: ") || trimmed === "data: [DONE]") continue;
              try {
                const parsed = JSON.parse(trimmed.slice(6));
                const choice = parsed.choices?.[0];
                if (!choice) continue;

                if (choice.finish_reason) finishReason = choice.finish_reason;

                const delta = choice.delta;
                if (!delta) continue;

                // Stream text content to client
                if (delta.content) {
                  iterationContent += delta.content;
                  fullAssistantContent += delta.content;
                  await sendSSE(JSON.stringify({
                    choices: [{ delta: { content: delta.content } }],
                  }));
                }

                // Accumulate tool calls
                if (delta.tool_calls) {
                  for (const tc of delta.tool_calls) {
                    const idx = tc.index ?? 0;
                    if (!toolCalls[idx]) {
                      toolCalls[idx] = { id: tc.id || "", function: { name: "", arguments: "" } };
                    }
                    if (tc.id) toolCalls[idx].id = tc.id;
                    if (tc.function?.name) toolCalls[idx].function.name += tc.function.name;
                    if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
                  }
                }
              } catch { /* skip partial JSON */ }
            }
          }

          // If no tool calls, we're done
          if (toolCalls.length === 0 || finishReason !== "tool_calls") {
            break;
          }

          // Execute tool calls and feed results back
          const assistantMsg: Record<string, unknown> = {
            role: "assistant",
            content: iterationContent || null,
            tool_calls: toolCalls.map((tc) => ({
              id: tc.id,
              type: "function",
              function: { name: tc.function.name, arguments: tc.function.arguments },
            })),
          };
          loopMessages.push(assistantMsg);

          for (const tc of toolCalls) {
            const toolName = tc.function.name;
            let args: Record<string, unknown> = {};
            try {
              args = JSON.parse(tc.function.arguments);
            } catch { /* empty args */ }

            await sendToolIndicator(toolName, "calling");
            const result = await executeTool(toolName, args, user.id, adminClient);
            await sendToolIndicator(toolName, "done", result);

            loopMessages.push({
              role: "tool",
              tool_call_id: tc.id,
              content: result,
            });
          }

          // Loop continues - AI will process tool results and potentially call more tools or respond
        }

        // Store the full assistant response
        if (fullAssistantContent) {
          await adminClient.from("messages").insert({
            conversation_id: conversationId,
            role: "assistant",
            content: fullAssistantContent,
          });
        }
      } catch (e) {
        console.error("Agent loop error:", e);
        await sendSSE(JSON.stringify({ error: e instanceof Error ? e.message : "Agent error" }));
      } finally {
        await sendSSE("[DONE]");
        await writer.close();
      }
    })();

    return new Response(readable, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
