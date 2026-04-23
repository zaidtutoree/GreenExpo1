import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Helper to query Supabase REST API
async function supabaseQuery(table: string, params: {
    select?: string;
    filters?: Record<string, { op: string; value: string }>;
    order?: string;
    limit?: number;
    single?: boolean;
}) {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    let url = `${supabaseUrl}/rest/v1/${table}?`;
    if (params.select) url += `select=${encodeURIComponent(params.select)}&`;
    if (params.filters) {
        for (const [key, { op, value }] of Object.entries(params.filters)) {
            url += `${key}=${op}.${encodeURIComponent(value)}&`;
        }
    }
    if (params.order) url += `order=${encodeURIComponent(params.order)}&`;
    if (params.limit) url += `limit=${params.limit}&`;

    const headers: Record<string, string> = {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json',
    };
    if (params.single) headers['Accept'] = 'application/vnd.pgrst.object+json';

    const response = await fetch(url, { headers });
    if (!response.ok) {
        const text = await response.text();
        return { data: null, error: { message: text } };
    }
    return { data: await response.json(), error: null };
}

// Helper to update Supabase REST API
async function supabaseUpdate(table: string, data: Record<string, any>, filters: Record<string, string>) {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    let url = `${supabaseUrl}/rest/v1/${table}?`;
    for (const [key, value] of Object.entries(filters)) {
        url += `${key}=eq.${encodeURIComponent(value)}&`;
    }

    const response = await fetch(url, {
        method: 'PATCH',
        headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal',
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const text = await response.text();
        return { error: { message: text } };
    }
    return { error: null };
}

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders });
    }

    try {
        const TELNYX_API_KEY = Deno.env.get('TELNYX_API_KEY');
        const SUPABASE_URL = Deno.env.get('SUPABASE_URL');

        if (!TELNYX_API_KEY) {
            throw new Error('Missing Telnyx credentials');
        }

        const { callId, toNumber, fromNumber } = await req.json();

        console.log('Telnyx send-to-voicemail request:', { callId, toNumber, fromNumber });

        // Check if the provided callId looks like a valid Telnyx Call Control ID
        const isValidCallControlId = (id: string): boolean => {
            if (!id) return false;
            return id.startsWith('v2:') || id.startsWith('v3:');
        };

        // First, look up the call in the database to get more info
        let callInfo: { call_sid: string; direction: string; status: string } | null = null;

        // Try to find an inbound call (to_number = agent's number, from_number = caller)
        let { data: callData } = await supabaseQuery('call_history', {
            select: 'call_sid,direction,status',
            filters: {
                to_number: { op: 'eq', value: toNumber },
                from_number: { op: 'eq', value: fromNumber },
            },
            order: 'created_at.desc',
            limit: 1,
        });

        console.log('Inbound call lookup result:', callData);

        if (callData && Array.isArray(callData) && callData.length > 0) {
            callInfo = callData[0];
        } else if (callData && !Array.isArray(callData) && callData.call_sid) {
            callInfo = callData;
        }

        // If not found, try outbound call (from_number = agent's number, to_number = customer)
        if (!callInfo) {
            const outboundResult = await supabaseQuery('call_history', {
                select: 'call_sid,direction,status',
                filters: {
                    from_number: { op: 'eq', value: toNumber },
                    to_number: { op: 'eq', value: fromNumber },
                },
                order: 'created_at.desc',
                limit: 1,
            });

            console.log('Outbound call lookup result:', outboundResult);

            if (outboundResult.data && Array.isArray(outboundResult.data) && outboundResult.data.length > 0) {
                callInfo = outboundResult.data[0];
            } else if (outboundResult.data && !Array.isArray(outboundResult.data) && outboundResult.data.call_sid) {
                callInfo = outboundResult.data;
            }
        }

        // If still not found, try a broader search
        if (!callInfo) {
            console.log('Trying broader search by agent number only...');
            const broadResult = await supabaseQuery('call_history', {
                select: 'call_sid,direction,status,from_number,to_number',
                filters: {
                    to_number: { op: 'eq', value: toNumber },
                },
                order: 'created_at.desc',
                limit: 5,
            });

            console.log('Broader search result:', broadResult.data);

            if (broadResult.data && Array.isArray(broadResult.data)) {
                for (const call of broadResult.data) {
                    if (call.call_sid && ['ringing', 'in-progress', 'answered'].includes(call.status)) {
                        callInfo = call;
                        console.log('Found call from broader search:', callInfo);
                        break;
                    }
                }
                if (!callInfo && broadResult.data.length > 0 && broadResult.data[0].call_sid) {
                    callInfo = broadResult.data[0];
                    console.log('Using most recent call from broader search:', callInfo);
                }
            }
        }

        // Determine the PSTN Call Control ID to use
        const pstnCallControlId = isValidCallControlId(callId) ? callId : callInfo?.call_sid || callId;
        const isInboundCall = callInfo?.direction === 'inbound';

        console.log('Call info:', { callInfo, pstnCallControlId, isInboundCall });

        // Check if this is an outbound bridged call by looking for bridge record
        const { data: bridgeData } = await supabaseQuery('telnyx_call_bridges', {
            select: 'webrtc_call_control_id',
            filters: {
                pstn_call_control_id: { op: 'eq', value: pstnCallControlId },
            },
            limit: 1,
        });

        console.log('Bridge lookup result:', bridgeData);

        let webrtcCallControlId: string | null = null;
        if (bridgeData && Array.isArray(bridgeData) && bridgeData.length > 0) {
            webrtcCallControlId = bridgeData[0].webrtc_call_control_id;
        } else if (bridgeData && !Array.isArray(bridgeData) && bridgeData.webrtc_call_control_id) {
            webrtcCallControlId = bridgeData.webrtc_call_control_id;
        }

        // OUTBOUND BRIDGED CALLS: Have a bridge record with webrtcCallControlId
        // These use Call Control API bridging and need special handling
        if (webrtcCallControlId) {
            console.log('Outbound bridged call detected, webrtcCallControlId:', webrtcCallControlId);

            // For outbound bridged calls, voicemail doesn't make sense conceptually
            // (you called them, they can't leave YOU a voicemail)
            // Return a user-friendly message
            return new Response(
                JSON.stringify({
                    success: false,
                    error: 'Send to voicemail is not available for outbound calls. Please end the call normally.',
                    action: 'not_supported',
                    info: 'Voicemail is for receiving messages from callers. On outbound calls you initiated, the other party cannot leave you a voicemail.'
                }),
                {
                    status: 400,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
                }
            );
        }

        // INBOUND TeXML CALLS: No bridge record, use hangup_for_voicemail flow
        // For inbound TeXML calls, the Call Control API redirect doesn't work (returns 404)
        // because the call is bridged via <Dial> in TeXML.
        // The solution is to:
        // 1. Mark the call status as 'voicemail-requested' in database
        // 2. Tell frontend to hang up
        // 3. The TeXML <Dial> action callback will see 'voicemail-requested' and route to voicemail

        console.log('Inbound TeXML call - using hangup_for_voicemail flow');

        // Update call status to 'voicemail-requested' so the voicemail TwiML handler knows to record
        let statusUpdated = false;

        // Try to update by call_sid first
        if (callInfo?.call_sid) {
            console.log('Updating call status by call_sid:', callInfo.call_sid);
            const updateResult = await supabaseUpdate('call_history', { status: 'voicemail-requested' }, { call_sid: callInfo.call_sid });
            statusUpdated = !updateResult.error;
            console.log('Update by call_sid result:', updateResult);
        }

        // If that didn't work, try updating by phone numbers
        if (!statusUpdated && toNumber && fromNumber) {
            console.log('Trying to update status by phone numbers...');
            const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
            const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

            const updateUrl = `${supabaseUrl}/rest/v1/call_history?to_number=eq.${encodeURIComponent(toNumber)}&from_number=eq.${encodeURIComponent(fromNumber)}&status=in.(ringing,in-progress,answered)&order=created_at.desc&limit=1`;

            const updateRes = await fetch(updateUrl, {
                method: 'PATCH',
                headers: {
                    'apikey': supabaseKey,
                    'Authorization': `Bearer ${supabaseKey}`,
                    'Content-Type': 'application/json',
                    'Prefer': 'return=minimal',
                },
                body: JSON.stringify({ status: 'voicemail-requested' }),
            });

            console.log('Update by phone numbers result:', updateRes.status);
            statusUpdated = updateRes.ok;
        }

        console.log('Status update completed:', statusUpdated);

        // Tell the frontend to hang up - the dial action callback will handle voicemail
        return new Response(
            JSON.stringify({
                success: true,
                message: 'Hang up to send caller to voicemail',
                action: 'hangup_for_voicemail',
                statusUpdated,
                info: 'For inbound calls, hanging up triggers the dial action callback which routes to voicemail automatically.'
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

    } catch (error: any) {
        console.error('Error sending to voicemail:', error);
        return new Response(
            JSON.stringify({
                success: false,
                error: error.message,
                details: typeof error === 'object' ? JSON.stringify(error) : String(error)
            }),
            {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            }
        );
    }
});
