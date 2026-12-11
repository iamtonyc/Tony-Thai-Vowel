import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const audioCache = new Map<string, { audioBase64: string; mimeType: string }>();

const app = express();
app.use(express.json());

app.post('/api/tts', async (req, res) => {
  const vowel = typeof req.body?.vowel === 'string' ? req.body.vowel.trim() : '';
  if (!vowel || vowel.length > 32) {
    res.status(400).json({ error: 'A valid Thai vowel is required.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
    });
    return;
  }

  const cached = audioCache.get(vowel);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: vowel,
              speechMetadata: {
                style:
                  'Clear, calm Thai language instructor pronouncing a single Thai vowel sound clearly in standard Thai.',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const inlineData =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData;

    if (!inlineData?.data) {
      res.status(502).json({
        error: 'Google TTS service did not return audio data.',
      });
      return;
    }

    const payload = {
      audioBase64: inlineData.data,
      mimeType: inlineData.mimeType || 'audio/wav',
    };

    if (audioCache.size < 100) {
      audioCache.set(vowel, payload);
    }

    res.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Google TTS request failed.';
    res.status(500).json({ error: message });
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
