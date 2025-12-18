import express from 'express';
import cors from 'cors';
import twilio from 'twilio';

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const apiKeySid = process.env.TWILIO_API_KEY_SID;
const apiKeySecret = process.env.TWILIO_API_KEY_SECRET;
const authToken = process.env.TWILIO_AUTH_TOKEN;

const AccessToken = twilio.jwt.AccessToken;
const VoiceGrant = AccessToken.VoiceGrant;
const VoiceResponse = twilio.twiml.VoiceResponse;

app.get('/api/token', (req, res) => {
  const identity = req.query.identity as string || 'user';
  
  if (!accountSid || !apiKeySid || !apiKeySecret) {
    return res.status(500).json({ error: 'Twilio credentials not configured' });
  }

  try {
    const accessToken = new AccessToken(
      accountSid,
      apiKeySid,
      apiKeySecret,
      { identity, ttl: 3600 }
    );

    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID,
      incomingAllow: true,
    });

    accessToken.addGrant(voiceGrant);

    res.json({
      token: accessToken.toJwt(),
      identity: identity,
      expiresIn: 3600,
    });
  } catch (error) {
    console.error('Token generation error:', error);
    res.status(500).json({ error: 'Failed to generate token' });
  }
});

app.post('/api/voice', (req, res) => {
  const to = req.body.To;
  const callerId = process.env.TWILIO_CALLER_ID || req.body.From;

  const response = new VoiceResponse();

  if (to) {
    if (to.startsWith('client:')) {
      const dial = response.dial({ callerId });
      dial.client(to.replace('client:', ''));
    } else {
      const dial = response.dial({ callerId });
      dial.number(to);
    }
  } else {
    response.say('No destination specified');
  }

  res.type('text/xml');
  res.send(response.toString());
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Twilio token server running on port ${PORT}`);
});
