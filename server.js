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

// Accept plain text bodies
app.use(express.text({ type: '*/*', limit: '1mb' }));

// Health check (Render uses this)
app.get('/', (req, res) => {
  res.status(200).send('Discord webhook forwarder is running. POST plain text to /webhook');
});

// Main endpoint – receives plain text and forwards to Discord
app.post('/webhook', async (req, res) => {
  if (!DISCORD_WEBHOOK_URL) {
    return res.status(500).send('DISCORD_WEBHOOK_URL is not configured');
  }

  const content = typeof req.body === 'string' ? req.body.trim() : '';

  if (!content) {
    return res.status(400).send('Empty body');
  }

  // Discord content limit is 2000 characters
  if (content.length > 2000) {
    return res.status(400).send('Message exceeds Discord 2000 character limit');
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
