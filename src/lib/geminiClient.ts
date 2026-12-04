const STORAGE_KEY = 'fihrist_gemini_api_key';

export function getSavedGeminiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(apiKey: string): void {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, cleaned);
}

export function clearGeminiKey(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export async function askGemini(prompt: string, systemInstruction?: string): Promise<string> {
  const apiKey = getSavedGeminiKey();
  if (!apiKey) {
    throw new Error('Devam etmek için lütfen önce kendi Gemini API anahtarınızı girin.');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errData = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(errData?.error?.message ?? `Gemini API hatası (HTTP ${res.status})`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new Error('Modelden boş yanıt döndü.');
  }
  return text;
}
