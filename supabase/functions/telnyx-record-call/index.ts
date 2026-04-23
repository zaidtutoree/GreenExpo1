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
      throw new Error("Telnyx API key not configured");
    }

    const { action, callId, userId, fromNumber, toNumber } = await req.json();
    console.log("Record call request:", { action, callId, userId, fromNumber, toNumber });

    if (!action) {
      throw new Error("action is required (start or stop)");
    }

    // Strategy: The mobile SDK's callId is NOT a Call Control ID.
    // We need to find the active call's call_control_id by:
    // 1. Looking up call_history for a recent active call with this user
    // 2. Or listing active calls from the Telnyx API

    let callControlId: string | null = null;

    // Method 1: Check if callId is already a valid Call Control ID format
    if (callId && (callId.startsWith("v2:") || callId.startsWith("v3:"))) {
      callControlId = callId;
      console.log("callId is already a Call Control ID:", callControlId);
    }

    // Method 2: Look up from call_history (inbound calls store call_control_id as call_sid)
    if (!callControlId && userId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

      if (supabaseUrl && supabaseKey) {
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const url = `${supabaseUrl}/rest/v1/call_history?user_id=eq.${userId}&created_at=gte.${encodeURIComponent(fiveMinutesAgo)}&order=created_at.desc&limit=1`;

        const dbResponse = await fetch(url, {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        });

        if (dbResponse.ok) {
          const calls = await dbResponse.json();
          if (calls?.length > 0 && calls[0].call_sid) {
            const storedCallSid = calls[0].call_sid;
            console.log("Found recent call_sid from DB:", storedCallSid);

            // Check if it's a Call Control ID format
            if (storedCallSid.startsWith("v2:") || storedCallSid.startsWith("v3:")) {
              callControlId = storedCallSid;
              console.log("Using call_control_id from DB:", callControlId);
            }
          }
        }
      }
    }

    // Method 3: List active calls from Telnyx API and find the one matching our numbers
    if (!callControlId) {
      console.log("Looking up active calls from Telnyx API...");

      const callsResponse = await fetch("https://api.telnyx.com/v2/calls", {
        headers: { Authorization: `Bearer ${telnyxApiKey}` },
      });

      if (callsResponse.ok) {
        const callsData = await callsResponse.json();
        const activeCalls = callsData?.data || [];
        console.log("Active calls found:", activeCalls.length);

        if (activeCalls.length > 0) {
          // Try to match by phone number
          for (const c of activeCalls) {
            const callFrom = c.from?.replace("+", "") || "";
            const callTo = c.to?.replace("+", "") || "";
            const searchFrom = (fromNumber || "").replace("+", "");
            const searchTo = (toNumber || "").replace("+", "");

            if (
              (searchFrom && (callFrom.includes(searchFrom) || callTo.includes(searchFrom))) ||
              (searchTo && (callFrom.includes(searchTo) || callTo.includes(searchTo)))
            ) {
              callControlId = c.call_control_id;
              console.log("Matched active call by phone number:", callControlId);
              break;
            }
          }

          // If no match by number, use the most recent active call
          if (!callControlId) {
            callControlId = activeCalls[0].call_control_id;
            console.log("Using most recent active call:", callControlId);
          }
        }
      } else {
        console.log("Failed to list active calls:", callsResponse.status);
      }
    }

    if (!callControlId) {
      throw new Error("Could not find an active call to record. No valid call_control_id found.");
    }

    console.log("Final call_control_id for recording:", callControlId);

    if (action === "start") {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const requestBody: Record<string, any> = {
        format: "mp3",
        channels: "single",
      };

      const response = await fetch(
        `https://api.telnyx.com/v2/calls/${callControlId}/actions/record_start`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${telnyxApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Record start error:", response.status, errorText);
        throw new Error(`Failed to start recording: ${errorText}`);
      }

      const result = await response.json();
      console.log("Recording started:", JSON.stringify(result));

      return new Response(
        JSON.stringify({ success: true, action: "started", callControlId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else if (action === "stop") {
      const response = await fetch(
        `https://api.telnyx.com/v2/calls/${callControlId}/actions/record_stop`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${telnyxApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error("Record stop error:", response.status, errorText);
        throw new Error(`Failed to stop recording: ${errorText}`);
      }

      return new Response(
        JSON.stringify({ success: true, action: "stopped" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else {
      throw new Error("action must be 'start' or 'stop'");
    }
  } catch (error) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : String(error) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
