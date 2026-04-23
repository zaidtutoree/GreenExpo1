import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// TeXML endpoint that plays hold music and frequently checks if agent has picked up
// If picked up, redirects the call to dial the agent's SIP
serve(async (req) => {
  const url = new URL(req.url);
  const callSid = url.searchParams.get('callSid') || '';
  const iteration = parseInt(url.searchParams.get('iteration') || '0');

  console.log('Hold music requested for call:', callSid, 'iteration:', iteration);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // Check if this call has been picked up by an agent
  if (callSid) {
    try {
      const queueResponse = await fetch(
        `${supabaseUrl}/rest/v1/call_queue?call_sid=eq.${encodeURIComponent(callSid)}&select=status,picked_up_by,from_number`,
        {
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Accept': 'application/vnd.pgrst.object+json',
            'Cache-Control': 'no-cache',
          },
        }
      );

      if (queueResponse.ok) {
        const queueData = await queueResponse.json();
        console.log('Queue status check:', { status: queueData?.status, picked_up_by: queueData?.picked_up_by });

        if (queueData?.status === 'picked_up' && queueData?.picked_up_by) {
          // Agent has picked up - get their SIP details and transfer the call
          // Build list of SIP endpoints for simultaneous ringing (desktop + mobile)
          console.log('Agent picked up! Getting SIP details for user:', queueData.picked_up_by);

          const sipEndpoints: string[] = [];

          // Desktop: per-session SIP from telnyx_webrtc_registrations
          const regResponse = await fetch(
            `${supabaseUrl}/rest/v1/telnyx_webrtc_registrations?user_id=eq.${encodeURIComponent(queueData.picked_up_by)}&select=sip_username`,
            {
              headers: {
                'apikey': supabaseKey,
                'Authorization': `Bearer ${supabaseKey}`,
                'Accept': 'application/vnd.pgrst.object+json',
              },
            }
          );

          console.log('SIP registration lookup response status:', regResponse.status);

          if (regResponse.ok) {
            const regData = await regResponse.json();
            console.log('SIP registration data:', regData);
            if (regData?.sip_username) {
              sipEndpoints.push(`sip:${regData.sip_username}@sip.telnyx.com`);
            }
          } else {
            console.log('SIP registration lookup failed:', await regResponse.text());
          }

          // Mobile: connection-level SIP from env var
          const mobileSipUsername = Deno.env.get('TELNYX_SIP_USERNAME');
          if (mobileSipUsername) {
            const mobileSipUri = `sip:${mobileSipUsername}@sip.telnyx.com`;
            // Avoid duplicates if desktop and mobile happen to use same credentials
            if (!sipEndpoints.includes(mobileSipUri)) {
              sipEndpoints.push(mobileSipUri);
              console.log('Added mobile SIP endpoint:', mobileSipUri);
            }
          }

          console.log('Total SIP endpoints for transfer:', sipEndpoints.length, sipEndpoints);

          if (sipEndpoints.length > 0) {
            // Escape caller number for XML
            const callerNumber = (queueData.from_number || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

            // Update queue status to connected
            await fetch(
              `${supabaseUrl}/rest/v1/call_queue?call_sid=eq.${encodeURIComponent(callSid)}`,
              {
                method: 'PATCH',
                headers: {
                  'apikey': supabaseKey,
                  'Authorization': `Bearer ${supabaseKey}`,
                  'Content-Type': 'application/json',
                  'Prefer': 'return=minimal',
                },
                body: JSON.stringify({
                  status: 'connected',
                  connected_at: new Date().toISOString()
                }),
              }
            );

            // Build <Sip> elements for simultaneous ringing on all endpoints
            const sipElements = sipEndpoints.map(uri => `    <Sip>${uri}</Sip>`).join('\n');

            const voicemailUrl = `${supabaseUrl}/functions/v1/telnyx-voicemail-twiml?callSid=${encodeURIComponent(callSid)}`;

            console.log('Returning TeXML to transfer call to', sipEndpoints.length, 'SIP endpoints');

            return new Response(
              `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Amy-Neural">Connecting you now.</Say>
  <Dial callerId="${callerNumber}" timeout="60" answerOnBridge="false" action="${voicemailUrl}">
${sipElements}
  </Dial>
</Response>`,
              { headers: { 'Content-Type': 'application/xml' } }
            );
          } else {
            console.log('No SIP credentials found (neither DB registration nor TELNYX_SIP_USERNAME env var)');
          }
        }
      }
    } catch (e) {
      console.error('Error checking queue status:', e);
    }
  }

  // Not picked up yet - play a short segment and check again quickly
  const nextIteration = iteration + 1;
  const checkUrl = `${supabaseUrl}/functions/v1/telnyx-hold-music?callSid=${encodeURIComponent(callSid)}&iteration=${nextIteration}`;

  // Every 3rd iteration, say the patience message
  const sayMessage = nextIteration % 3 === 0
    ? `<Say voice="Polly.Amy-Neural">Thank you for your patience. An agent will be with you shortly.</Say>`
    : '';

  // Play music for just ~10 seconds (loop=1), then redirect to check again
  const texml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Play loop="1">https://s3.amazonaws.com/com.twilio.sounds.music/ClockworkWaltz.mp3</Play>
  ${sayMessage}
  <Redirect>${checkUrl.replace(/&/g, '&amp;')}</Redirect>
</Response>`;

  return new Response(texml, {
    headers: { 'Content-Type': 'application/xml' },
  });
});
