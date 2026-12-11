import { GoogleGenAI } from '@google/genai';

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

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 });
  }

  let body: { vowel?: unknown } = {};
  try {
    body = (await req.json()) as { vowel?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const vowel = typeof body.vowel === 'string' ? body.vowel.trim() : '';
  if (!vowel || vowel.length > 32) {
    return Response.json(
      { error: 'A valid Thai vowel is required.' },
      { status: 400 }
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    return Response.json(
      {
        error:
          'GEMINI_API_KEY is not configured in Netlify environment variables.',
      },
      { status: 500 }
    );
  }

  const cached = audioCache.get(vowel);
  if (cached) {
    return Response.json(cached);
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
      return Response.json(
        { error: 'Google TTS service did not return audio data.' },
        { status: 502 }
      );
    }

    const payload = {
      audioBase64: inlineData.data,
      mimeType: inlineData.mimeType || 'audio/wav',
    };

    if (audioCache.size < 100) {
      audioCache.set(vowel, payload);
    }

    return Response.json(payload);
  } catch (err) {
    const rawMessage =
      err instanceof Error ? err.message : 'Google TTS request failed.';
    if (
      rawMessage.includes('RESOURCE_EXHAUSTED') ||
      rawMessage.includes('429') ||
      rawMessage.toLowerCase().includes('quota')
    ) {
      return Response.json(
        {
          error:
            'Google TTS rate limit reached (free tier allows 3 requests per minute). Wait a moment and try again, or use a billing-enabled API key.',
        },
        { status: 429 }
      );
    }
    if (
      rawMessage.includes('API_KEY_INVALID') ||
      rawMessage.includes('PERMISSION_DENIED') ||
      rawMessage.includes('403')
    ) {
      return Response.json(
        {
          error:
            'Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in Netlify environment variables.',
        },
        { status: 403 }
      );
    }
    return Response.json({ error: rawMessage }, { status: 500 });
  }
};
