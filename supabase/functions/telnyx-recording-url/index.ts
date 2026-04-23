import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const telnyxApiKey = Deno.env.get("TELNYX_API_KEY");
    if (!telnyxApiKey) {
      return new Response(JSON.stringify({ error: "Telnyx API key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const recordingId = body?.recording_id;
    console.log("Recording request for ID:", recordingId);

    if (!recordingId) {
      return new Response(JSON.stringify({ error: "recording_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Use Telnyx's direct download endpoint
    const downloadUrl = `https://api.telnyx.com/v2/recordings/${recordingId}/actions/download`;
    console.log("Downloading from:", downloadUrl);

    const audioResponse = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${telnyxApiKey}` },
    });

    console.log("Download response status:", audioResponse.status);
    console.log("Download response content-type:", audioResponse.headers.get("content-type"));

    if (!audioResponse.ok) {
      const errorText = await audioResponse.text();
      console.error("Download error:", audioResponse.status, errorText);

      // Fallback: try the metadata approach to get URLs
      console.log("Trying metadata fallback...");
      const metaResponse = await fetch(`https://api.telnyx.com/v2/recordings/${recordingId}`, {
        headers: { Authorization: `Bearer ${telnyxApiKey}` },
      });

      if (metaResponse.ok) {
        const meta = await metaResponse.json();
        console.log("Recording metadata:", JSON.stringify(meta?.data, null, 2));

        // Try all possible URL fields
        const urls = [
          meta?.data?.download_urls?.mp3,
          meta?.data?.download_urls?.wav,
          meta?.data?.recording_urls?.mp3,
          meta?.data?.recording_urls?.wav,
        ].filter(Boolean);

        console.log("Available URLs:", urls);

        for (const url of urls) {
          console.log("Trying URL:", url);
          const retry = await fetch(url);
          if (retry.ok) {
            const audioBytes = new Uint8Array(await retry.arrayBuffer());
            console.log("Success! Audio size:", audioBytes.byteLength);
            let binary = "";
            for (let i = 0; i < audioBytes.byteLength; i++) {
              binary += String.fromCharCode(audioBytes[i]);
            }
            return new Response(JSON.stringify({ url: `data:audio/mpeg;base64,${btoa(binary)}` }), {
              status: 200,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          console.log("URL failed with status:", retry.status);
        }
      }

      return new Response(JSON.stringify({
        error: `Recording download failed: ${audioResponse.status}`,
        details: errorText,
      }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if the response redirected to a direct URL
    const finalUrl = audioResponse.url;
    if (finalUrl && finalUrl !== downloadUrl && !finalUrl.includes("api.telnyx.com")) {
      // It redirected to a pre-signed URL, return that directly
      console.log("Redirected to pre-signed URL");
      return new Response(JSON.stringify({ url: finalUrl }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Convert audio bytes to base64 data URI
    const audioBytes = new Uint8Array(await audioResponse.arrayBuffer());
    console.log("Audio downloaded, size:", audioBytes.byteLength);

    let binary = "";
    for (let i = 0; i < audioBytes.byteLength; i++) {
      binary += String.fromCharCode(audioBytes[i]);
    }
    const base64Audio = btoa(binary);

    return new Response(JSON.stringify({ url: `data:audio/mpeg;base64,${base64Audio}` }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Unhandled error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
