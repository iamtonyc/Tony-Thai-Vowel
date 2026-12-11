import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const audioCache = new Map<string, { audioBase64: string; mimeType: string }>();

async function fetchGoogleTtsAudio(
  vowel: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const cached = audioCache.get(vowel);
  if (cached) {
    return cached;
  }

  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
    vowel
  )}&tl=th&client=tw-ob`;

  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Referer: 'https://translate.google.com/',
    },
  });

  if (!response.ok) {
    throw new Error(`Google TTS service returned status ${response.status}.`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('Google TTS service returned empty audio.');
  }

  const payload = {
    audioBase64: Buffer.from(arrayBuffer).toString('base64'),
    mimeType: response.headers.get('content-type') || 'audio/mpeg',
  };

  if (audioCache.size < 100) {
    audioCache.set(vowel, payload);
  }

  return payload;
}

const app = express();
app.use(express.json());

app.post('/api/tts', async (req, res) => {
  const vowel = typeof req.body?.vowel === 'string' ? req.body.vowel.trim() : '';
  if (!vowel || vowel.length > 32) {
    res.status(400).json({ error: 'A valid Thai vowel is required.' });
    return;
  }

  try {
    const payload = await fetchGoogleTtsAudio(vowel);
    res.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Google TTS request failed.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const server = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
