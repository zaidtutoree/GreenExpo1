import { createClient } from '@supabase/supabase-js';

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const apiKeySid = process.env.TWILIO_API_KEY_SID;
const apiKeySecret = process.env.TWILIO_API_KEY_SECRET;

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

interface TokenRequest {
  userId: string;
  identity: string;
}

interface TokenResponse {
  token: string;
  identity: string;
  expiresIn: number;
}

export async function generateAccessToken(request: TokenRequest): Promise<TokenResponse> {
  if (!accountSid || !apiKeySid || !apiKeySecret) {
    throw new Error('Twilio credentials not configured');
  }

  const AccessToken = require('twilio').jwt.AccessToken;
  const VoiceGrant = AccessToken.VoiceGrant;

  const voiceGrant = new VoiceGrant({
    outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID,
    incomingAllow: true,
  });

  const token = new AccessToken(
    accountSid,
    apiKeySid,
    apiKeySecret,
    { 
      identity: request.identity,
      ttl: 3600,
    }
  );

  token.addGrant(voiceGrant);

  return {
    token: token.toJwt(),
    identity: request.identity,
    expiresIn: 3600,
  };
}

export async function getUserPhoneNumber(userId: string): Promise<string | null> {
  if (!supabaseUrl || !supabaseServiceKey) {
    return null;
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  
  const { data, error } = await supabase
    .from('phone_numbers')
    .select('phone_number')
    .eq('user_id', userId)
    .eq('is_primary', true)
    .single();

  if (error || !data) {
    return null;
  }

  return data.phone_number;
}
