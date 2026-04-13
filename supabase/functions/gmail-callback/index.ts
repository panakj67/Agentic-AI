import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const userId = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error) {
      return new Response(htmlPage("Gmail connection failed", `Error: ${error}. You can close this window.`), {
        headers: { "Content-Type": "text/html" },
      });
    }

    if (!code || !userId) {
      return new Response(htmlPage("Missing parameters", "Missing code or state. Please try again."), {
        headers: { "Content-Type": "text/html" },
      });
    }

    const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
    const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const redirectUri = `${SUPABASE_URL}/functions/v1/gmail-callback`;

    // Exchange code for tokens
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResp.ok) {
      const errText = await tokenResp.text();
      console.error("Token exchange failed:", errText);
      return new Response(htmlPage("Token exchange failed", "Could not exchange code for tokens. Please try again."), {
        headers: { "Content-Type": "text/html" },
      });
    }

    const tokens = await tokenResp.json();

    // Get user email from Gmail
    const profileResp = await fetch("https://www.googleapis.com/gmail/v1/users/me/profile", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = profileResp.ok ? await profileResp.json() : {};

    const expiresAt = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();

    // Store tokens using service role (bypasses RLS)
    const adminClient = createClient(SUPABASE_URL, serviceKey);
    const { error: dbError } = await adminClient
      .from("gmail_tokens")
      .upsert({
        user_id: userId,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: expiresAt,
        email: profile.emailAddress || null,
      }, { onConflict: "user_id" });

    if (dbError) {
      console.error("DB error:", dbError);
      return new Response(htmlPage("Database error", "Could not save Gmail tokens. Please try again."), {
        headers: { "Content-Type": "text/html" },
      });
    }

    return new Response(htmlPage("Gmail Connected! ✅", `Successfully connected ${profile.emailAddress || "your Gmail account"}. You can close this window and return to the app.`), {
      headers: { "Content-Type": "text/html" },
    });
  } catch (e) {
    console.error("gmail-callback error:", e);
    return new Response(htmlPage("Error", "An unexpected error occurred."), {
      headers: { "Content-Type": "text/html" },
    });
  }
});

function htmlPage(title: string, message: string): string {
  return `<!DOCTYPE html>
<html><head><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#0a0a0a;color:#fff}
.card{text-align:center;padding:2rem;border-radius:12px;background:#1a1a1a;border:1px solid #333;max-width:400px}
h1{font-size:1.5rem;margin-bottom:1rem}p{color:#aaa;line-height:1.6}</style>
</head><body><div class="card"><h1>${title}</h1><p>${message}</p></div>
<script>setTimeout(()=>window.close(),3000)</script></body></html>`;
}
