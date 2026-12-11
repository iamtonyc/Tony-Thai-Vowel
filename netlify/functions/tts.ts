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

  const cached = audioCache.get(vowel);
  if (cached) {
    return Response.json(cached);
  }

  try {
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
      return Response.json(
        { error: `Google TTS service returned status ${response.status}.` },
        { status: 502 }
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return Response.json(
        { error: 'Google TTS service returned empty audio.' },
        { status: 502 }
      );
    }

    const payload = {
      audioBase64: Buffer.from(arrayBuffer).toString('base64'),
      mimeType: response.headers.get('content-type') || 'audio/mpeg',
    };

    if (audioCache.size < 100) {
      audioCache.set(vowel, payload);
    }

    return Response.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Google TTS request failed.';
    return Response.json({ error: message }, { status: 502 });
  }
};
