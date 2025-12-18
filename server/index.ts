import express from 'express';
import cors from 'cors';
import { generateAccessToken, getUserPhoneNumber } from './twilio-token';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.post('/api/twilio/token', async (req, res) => {
  try {
    const { userId, identity } = req.body;

    if (!userId || !identity) {
      return res.status(400).json({ error: 'userId and identity are required' });
    }

    const tokenResponse = await generateAccessToken({ userId, identity });
    res.json(tokenResponse);
  } catch (error) {
    console.error('Error generating token:', error);
    res.status(500).json({ error: 'Failed to generate access token' });
  }
});

app.post('/api/twilio/voice', (req, res) => {
  const VoiceResponse = require('twilio').twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  const to = req.body.To;
  const callerId = req.body.From || process.env.TWILIO_CALLER_ID;

  if (to) {
    const dial = twiml.dial({ callerId });
    
    if (to.startsWith('client:')) {
      dial.client(to.replace('client:', ''));
    } else {
      dial.number(to);
    }
  } else {
    twiml.say('No destination specified');
  }

  res.type('text/xml');
  res.send(twiml.toString());
});

app.post('/api/twilio/incoming', async (req, res) => {
  const VoiceResponse = require('twilio').twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  const to = req.body.To;
  
  const dial = twiml.dial();
  dial.client(to);

  res.type('text/xml');
  res.send(twiml.toString());
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Twilio token server running on port ${PORT}`);
});

export default app;
