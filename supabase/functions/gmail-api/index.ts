import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function getValidAccessToken(userId: string, adminClient: any): Promise<string> {
  const { data: tokenRow, error } = await adminClient
    .from("gmail_tokens")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (error || !tokenRow) throw new Error("Gmail not connected. Please connect your Gmail account first.");

  // Check if token is expired (with 60s buffer)
  if (new Date(tokenRow.expires_at).getTime() < Date.now() + 60000) {
    // Refresh the token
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
      const errText = await refreshResp.text();
      console.error("Token refresh failed:", errText);
      // Delete stale tokens
      await adminClient.from("gmail_tokens").delete().eq("user_id", userId);
      throw new Error("Gmail token expired and refresh failed. Please reconnect your Gmail account.");
    }

    const newTokens = await refreshResp.json();
    const expiresAt = new Date(Date.now() + (newTokens.expires_in || 3600) * 1000).toISOString();

    await adminClient.from("gmail_tokens").update({
      access_token: newTokens.access_token,
      expires_at: expiresAt,
    }).eq("user_id", userId);

    return newTokens.access_token;
  }

  return tokenRow.access_token;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabaseClient = createClient(SUPABASE_URL, supabaseKey, {
      global: { headers: { Authorization: authHeader || "" } },
    });
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(SUPABASE_URL, serviceKey);
    const { action, ...params } = await req.json();

    let result: unknown;

    switch (action) {
      case "read_emails": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const gmailHeaders = { Authorization: `Bearer ${accessToken}` };
        const maxResults = params.max_results || 10;
        const q = params.query || "in:inbox";
        const listResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(q)}`,
          { headers: gmailHeaders }
        );
        if (!listResp.ok) throw new Error(`Gmail list failed [${listResp.status}]: ${await listResp.text()}`);
        const listData = await listResp.json();

        const emails = [];
        for (const msg of (listData.messages || []).slice(0, maxResults)) {
          const msgResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
            { headers: gmailHeaders }
          );
          if (!msgResp.ok) continue;
          const msgData = await msgResp.json();
          const headers = msgData.payload?.headers || [];
          emails.push({
            id: msgData.id,
            threadId: msgData.threadId,
            snippet: msgData.snippet,
            subject: headers.find((h: any) => h.name === "Subject")?.value || "(no subject)",
            from: headers.find((h: any) => h.name === "From")?.value || "",
            to: headers.find((h: any) => h.name === "To")?.value || "",
            date: headers.find((h: any) => h.name === "Date")?.value || "",
            labelIds: msgData.labelIds || [],
          });
        }
        result = { emails, total: listData.resultSizeEstimate || 0 };
        break;
      }

      case "read_email_body": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const gmailHeaders = { Authorization: `Bearer ${accessToken}` };
        const msgResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${params.message_id}?format=full`,
          { headers: gmailHeaders }
        );
        if (!msgResp.ok) throw new Error(`Gmail read failed [${msgResp.status}]: ${await msgResp.text()}`);
        const msgData = await msgResp.json();

        const headers = msgData.payload?.headers || [];
        let body = "";
        // Extract plain text body
        function extractBody(part: any): string {
          if (part.mimeType === "text/plain" && part.body?.data) {
            return atob(part.body.data.replace(/-/g, "+").replace(/_/g, "/"));
          }
          if (part.parts) {
            for (const p of part.parts) {
              const result = extractBody(p);
              if (result) return result;
            }
          }
          return "";
        }
        body = extractBody(msgData.payload) || msgData.snippet || "";

        result = {
          id: msgData.id,
          threadId: msgData.threadId,
          subject: headers.find((h: any) => h.name === "Subject")?.value || "",
          from: headers.find((h: any) => h.name === "From")?.value || "",
          to: headers.find((h: any) => h.name === "To")?.value || "",
          date: headers.find((h: any) => h.name === "Date")?.value || "",
          body,
        };
        break;
      }

      case "send_email": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const gmailHeaders = { Authorization: `Bearer ${accessToken}` };
        const { to, subject, body, in_reply_to, thread_id } = params;
        if (!to || !subject || !body) throw new Error("Missing required fields: to, subject, body");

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
${String(body).split("\n").map((line: string) => line.trim() ? `<p style="margin:0 0 14px 0;">${line}</p>` : "").join("\n")}
</td></tr>
<tr><td style="padding:20px 40px 30px;border-top:1px solid #e5e7eb;">
<p style="margin:0;color:#9ca3af;font-size:12px;">This email was sent automatically by your AI assistant.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

        const messageParts = [
          `To: ${to}`,
          `Subject: ${subject}`,
          "Content-Type: text/html; charset=utf-8",
          "MIME-Version: 1.0",
        ];
        if (in_reply_to) {
          messageParts.push(`In-Reply-To: ${in_reply_to}`);
          messageParts.push(`References: ${in_reply_to}`);
        }
        messageParts.push("", htmlBody);

        const raw = btoa(unescape(encodeURIComponent(messageParts.join("\r\n"))))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "");

        const sendBody: any = { raw };
        if (thread_id) sendBody.threadId = thread_id;

        const sendResp = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: { ...gmailHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(sendBody),
        });
        if (!sendResp.ok) throw new Error(`Gmail send failed [${sendResp.status}]: ${await sendResp.text()}`);
        const sendData = await sendResp.json();
        result = { success: true, messageId: sendData.id, threadId: sendData.threadId };
        break;
      }

      case "check_connection": {
        const { data: tokenRow } = await adminClient
          .from("gmail_tokens")
          .select("email")
          .eq("user_id", user.id)
          .single();
        result = { connected: !!tokenRow, email: tokenRow?.email || null };
        break;
      }

      case "list_calendar_events": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const calHeaders = { Authorization: `Bearer ${accessToken}` };
        const timeMin = params.time_min || new Date().toISOString();
        const timeMax = params.time_max || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const maxResults = params.max_results || 10;
        const calResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin as string)}&timeMax=${encodeURIComponent(timeMax as string)}&maxResults=${maxResults}&singleEvents=true&orderBy=startTime`,
          { headers: calHeaders }
        );
        if (!calResp.ok) throw new Error(`Calendar API error [${calResp.status}]: ${await calResp.text()}`);
        const calData = await calResp.json();
        const events = (calData.items || []).map((e: any) => ({
          id: e.id,
          summary: e.summary || "(no title)",
          description: e.description || "",
          start: e.start?.dateTime || e.start?.date || "",
          end: e.end?.dateTime || e.end?.date || "",
          location: e.location || "",
          htmlLink: e.htmlLink || "",
          status: e.status || "",
        }));
        result = { events, total: events.length };
        break;
      }

      case "create_calendar_event": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const calHeaders = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
        const eventBody: any = {
          summary: params.summary,
          description: params.description || "",
          start: params.all_day
            ? { date: params.start_date }
            : { dateTime: params.start_datetime, timeZone: params.timezone || "Asia/Kolkata" },
          end: params.all_day
            ? { date: params.end_date || params.start_date }
            : { dateTime: params.end_datetime, timeZone: params.timezone || "Asia/Kolkata" },
        };
        if (params.location) eventBody.location = params.location;
        if (params.attendees) {
          eventBody.attendees = (params.attendees as string[]).map((email: string) => ({ email }));
        }
        const createResp = await fetch(
          "https://www.googleapis.com/calendar/v3/calendars/primary/events",
          { method: "POST", headers: calHeaders, body: JSON.stringify(eventBody) }
        );
        if (!createResp.ok) throw new Error(`Calendar create failed [${createResp.status}]: ${await createResp.text()}`);
        const created = await createResp.json();
        result = { success: true, event: { id: created.id, summary: created.summary, start: created.start, end: created.end, htmlLink: created.htmlLink } };
        break;
      }

      case "update_calendar_event": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const calHeaders = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
        const patchBody: any = {};
        if (params.summary) patchBody.summary = params.summary;
        if (params.description !== undefined) patchBody.description = params.description;
        if (params.start_datetime) patchBody.start = { dateTime: params.start_datetime, timeZone: params.timezone || "Asia/Kolkata" };
        if (params.end_datetime) patchBody.end = { dateTime: params.end_datetime, timeZone: params.timezone || "Asia/Kolkata" };
        if (params.location) patchBody.location = params.location;
        const patchResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${params.event_id}`,
          { method: "PATCH", headers: calHeaders, body: JSON.stringify(patchBody) }
        );
        if (!patchResp.ok) throw new Error(`Calendar update failed [${patchResp.status}]: ${await patchResp.text()}`);
        const updated = await patchResp.json();
        result = { success: true, event: { id: updated.id, summary: updated.summary, start: updated.start, end: updated.end } };
        break;
      }

      case "delete_calendar_event": {
        const accessToken = await getValidAccessToken(user.id, adminClient);
        const calHeaders = { Authorization: `Bearer ${accessToken}` };
        const delResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${params.event_id}`,
          { method: "DELETE", headers: calHeaders }
        );
        if (!delResp.ok && delResp.status !== 410) throw new Error(`Calendar delete failed [${delResp.status}]: ${await delResp.text()}`);
        result = { success: true, deleted: params.event_id };
        break;
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("gmail-api error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
