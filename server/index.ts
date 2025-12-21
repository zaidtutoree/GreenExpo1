import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const telnyxSipUsername = process.env.TELNYX_SIP_USERNAME;
const telnyxSipPassword = process.env.TELNYX_SIP_PASSWORD;
const telnyxCallerIdNumber = process.env.TELNYX_CALLER_ID_NUMBER;

app.get('/telnyx-credentials', (req, res) => {
  if (!telnyxSipUsername || !telnyxSipPassword) {
    return res.status(500).json({ error: 'Telnyx credentials not configured' });
  }

  res.json({
    login: telnyxSipUsername,
    password: telnyxSipPassword,
    callerIdNumber: telnyxCallerIdNumber || '',
    callerIdName: 'GreenCaller',
  });
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok',
    provider: 'telnyx',
    configured: !!(telnyxSipUsername && telnyxSipPassword)
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Telnyx credentials server running on port ${PORT}`);
});
