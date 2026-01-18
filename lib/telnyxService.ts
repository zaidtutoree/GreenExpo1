import { getSupabaseClient } from './supabase';

const TELNYX_TOKEN_URL = 'https://vgvsgoffbfqzgcecavfj.supabase.co/functions/v1/telnyx-generate-token';

export interface TelnyxCredentials {
  login: string;
  password: string;
  callerIdName?: string;
  callerIdNumber?: string;
}

export async function getTelnyxCredentials(): Promise<TelnyxCredentials | null> {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) {
      console.error('Supabase client not available');
      return null;
    }
    
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session?.access_token) {
      console.error('No auth session available for Telnyx credentials');
      return null;
    }

    const userId = session.user?.id;
    if (!userId) {
      console.error('No user ID available');
      return null;
    }

    console.log('Fetching Telnyx credentials for user:', userId);
    
    const response = await fetch(TELNYX_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ userId }),
    });
    
    if (!response.ok) {
      console.error('Failed to get Telnyx credentials:', response.status);
      const errorText = await response.text();
      console.error('Error response:', errorText);
      return null;
    }
    
    const data = await response.json();
    console.log('Telnyx credentials response:', JSON.stringify(data));
    
    const credentials = {
      login: data.sipUsername || data.sip_username || data.login,
      password: data.sipPassword || data.sip_password || data.password,
      callerIdName: data.callerIdName || data.caller_id_name,
      callerIdNumber: data.callerIdNumber || data.caller_id_number,
    };
    
    console.log('Parsed credentials - login:', credentials.login ? 'present' : 'missing', 'password:', credentials.password ? 'present' : 'missing');
    
    return credentials;
  } catch (error) {
    console.error('Error fetching Telnyx credentials:', error);
    return null;
  }
}
