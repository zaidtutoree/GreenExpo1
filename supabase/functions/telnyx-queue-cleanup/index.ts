import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.1?target=deno";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const debug: any[] = [];

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const TELNYX_API_KEY = Deno.env.get('TELNYX_API_KEY');
    debug.push({ step: 'init', hasApiKey: !!TELNYX_API_KEY });

    // Get all queue entries that are still waiting or ringing
    const { data: queueItems, error } = await supabase
      .from('call_queue')
      .select('id, call_sid, status, created_at')
      .in('status', ['waiting', 'ringing']);

    debug.push({ step: 'query', found: queueItems?.length || 0, error: error?.message || null });

    if (error || !queueItems || queueItems.length === 0) {
      return new Response(JSON.stringify({ cleaned: 0, checked: 0, debug }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let cleaned = 0;

    for (const item of queueItems) {
      const itemDebug: any = { id: item.id, call_sid: item.call_sid, status: item.status };

      if (TELNYX_API_KEY && item.call_sid) {
        try {
          const callResponse = await fetch(
            `https://api.telnyx.com/v2/calls/${encodeURIComponent(item.call_sid)}`,
            { headers: { 'Authorization': `Bearer ${TELNYX_API_KEY}` } }
          );

          itemDebug.apiStatus = callResponse.status;

          if (callResponse.status === 404) {
            itemDebug.action = 'clean_404';
          } else if (callResponse.ok) {
            const callData = await callResponse.json();
            itemDebug.isAlive = callData?.data?.is_alive;
            if (callData?.data?.is_alive === false) {
              itemDebug.action = 'clean_not_alive';
            } else {
              itemDebug.action = 'skip_alive';
            }
          } else {
            const body = await callResponse.text();
            itemDebug.apiBody = body.substring(0, 200);
            itemDebug.action = 'skip_api_error';
          }
        } catch (e) {
          itemDebug.action = 'skip_exception';
          itemDebug.error = String(e);
        }
      } else {
        itemDebug.action = 'skip_no_key_or_sid';
      }

      if (itemDebug.action?.startsWith('clean')) {
        const { error: updateError } = await supabase
          .from('call_queue')
          .update({ status: 'abandoned' })
          .eq('id', item.id);

        itemDebug.updateError = updateError?.message || null;
        if (!updateError) cleaned++;
      }

      debug.push(itemDebug);
    }

    return new Response(JSON.stringify({ cleaned, checked: queueItems.length, debug }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error', debug }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
