import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    // Find all due, undelivered reminders
    const now = new Date().toISOString();
    const { data: dueReminders, error: fetchError } = await adminClient
      .from("reminders")
      .select("*")
      .eq("delivered", false)
      .lte("remind_at", now)
      .limit(100);

    if (fetchError) throw fetchError;
    if (!dueReminders || dueReminders.length === 0) {
      return new Response(JSON.stringify({ processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let processed = 0;
    for (const reminder of dueReminders) {
      // Create notification
      const { error: notifError } = await adminClient
        .from("notifications")
        .insert({
          user_id: reminder.user_id,
          title: `⏰ ${reminder.title}`,
          message: reminder.message || `Reminder: ${reminder.title}`,
          type: "info",
        });

      if (!notifError) {
        // Mark as delivered
        await adminClient
          .from("reminders")
          .update({ delivered: true })
          .eq("id", reminder.id);
        processed++;
      }
    }

    return new Response(JSON.stringify({ processed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("reminder-cron error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
