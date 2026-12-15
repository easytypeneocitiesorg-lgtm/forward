const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;

// CORS – allow browser requests from any origin
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// Accept ANY body type as a raw buffer (up to 1 MB)
app.use(express.raw({ type: '*/*', limit: '1mb' }));

// Health check (Render uses this)
app.get('/', (req, res) => {
  res.status(200).send('Discord webhook forwarder is running. POST any data to /webhook');
});

// Main endpoint – receives any data and forwards it to Discord as text
app.post('/webhook', async (req, res) => {
  if (!DISCORD_WEBHOOK_URL) {
    return res.status(500).send('DISCORD_WEBHOOK_URL is not configured');
  }

  // Convert whatever was sent into a string
  let content = '';

  if (Buffer.isBuffer(req.body)) {
    content = req.body.toString('utf8').trim();
  } else if (typeof req.body === 'string') {
    content = req.body.trim();
  } else if (req.body != null) {
    // Fallback for objects
    content = JSON.stringify(req.body);
  }

  if (!content) {
    return res.status(400).send('Empty body');
  }

  // Filter 1: if exact ".ROB" is found (case-sensitive), keep only from that point onward
  const marker = '.ROB';
  const markerIndex = content.indexOf(marker);
  if (markerIndex !== -1) {
    content = content.slice(markerIndex);
  }

  // Filter 2: if ";" is found, remove it and everything after it
  const semicolonIndex = content.indexOf(';');
  if (semicolonIndex !== -1) {
    content = content.slice(0, semicolonIndex);
  }

  // Discord content limit is 2000 characters — truncate if needed
  if (content.length > 2000) {
    content = content.slice(0, 2000);
  }

  try {
    const response = await fetch(DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Discord webhook error:', response.status, errorText);
      return res.status(502).send(`Discord webhook failed: ${response.status}`);
    }

    res.status(200).send('OK');
  } catch (err) {
    console.error('Forward error:', err);
    res.status(500).send('Failed to forward message');
  }
});

app.listen(PORT, () => {
  console.log(`Listening on port ${PORT}`);
});
