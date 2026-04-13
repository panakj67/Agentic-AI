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
    const authHeader = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

    const { documentId } = await req.json();
    const adminClient = createClient(supabaseUrl, serviceKey);

    // Get document record
    const { data: doc, error: docErr } = await adminClient
      .from("documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (docErr || !doc) {
      return new Response(JSON.stringify({ error: "Document not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update status to processing
    await adminClient.from("documents").update({ status: "processing" }).eq("id", documentId);

    // Download file - from ImageKit URL or Supabase storage
    let fileData: Blob | null = null;

    if (doc.imagekit_url) {
      try {
        const resp = await fetch(doc.imagekit_url);
        if (resp.ok) {
          fileData = await resp.blob();
        }
      } catch (e) {
        console.error("Failed to download from ImageKit:", e);
      }
    }

    if (!fileData && doc.storage_path) {
      const { data: storageData, error: dlErr } = await adminClient.storage
        .from("documents")
        .download(doc.storage_path);
      if (!dlErr && storageData) {
        fileData = storageData;
      }
    }

    if (!fileData) {
      await adminClient.from("documents").update({ status: "ready" }).eq("id", documentId);
      return new Response(JSON.stringify({ error: "Failed to download file" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let extractedText = "";
    const fileType = doc.file_type?.toUpperCase();

    if (fileType === "TXT" || fileType === "CSV" || fileType === "MD") {
      extractedText = await fileData.text();
    } else if (fileType === "PDF") {
      // For PDF, use AI to extract text from the raw content
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (!LOVABLE_API_KEY) {
        await adminClient.from("documents").update({ status: "ready" }).eq("id", documentId);
        return new Response(JSON.stringify({ error: "AI key not configured" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Convert PDF to base64 for the AI to process
      const arrayBuffer = await fileData.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);

      const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash-lite",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Extract ALL text from this PDF. Return ONLY the raw text, preserving structure. No commentary.",
                },
                {
                  type: "image_url",
                  image_url: { url: `data:application/pdf;base64,${base64}` },
                },
              ],
            },
          ],
        }),
      });

      if (aiResp.ok) {
        const aiData = await aiResp.json();
        extractedText = aiData.choices?.[0]?.message?.content || "";
      } else {
        // Fallback: try to extract raw text from PDF bytes
        const rawText = await fileData.text();
        // Very basic PDF text extraction - grab text between stream markers
        const matches = rawText.match(/\(([^)]+)\)/g);
        extractedText = matches ? matches.map(m => m.slice(1, -1)).join(" ") : "Could not extract text from PDF.";
      }
    } else {
      extractedText = `Unsupported file type: ${fileType}`;
    }

    // Truncate to ~50k chars to stay within DB limits
    if (extractedText.length > 50000) {
      extractedText = extractedText.substring(0, 50000) + "\n\n[Content truncated]";
    }

    // Store extracted text
    await adminClient.from("documents").update({
      content: extractedText,
      status: "analyzed",
    }).eq("id", documentId);

    return new Response(JSON.stringify({ success: true, length: extractedText.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("extract-text error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
