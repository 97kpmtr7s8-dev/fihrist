import { useState, useEffect } from 'react';
import { getSavedGeminiKey, saveGeminiKey, clearGeminiKey } from '../lib/geminiClient.ts';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function ApiKeyModal({ isOpen, onClose, onSaved }: ApiKeyModalProps) {
  const [keyInput, setKeyInput] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setKeyInput(getSavedGeminiKey());
      setStatusMessage('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = () => {
    if (!keyInput.trim()) {
      setStatusMessage('Lütfen geçerli bir API anahtarı girin.');
      return;
    }
    saveGeminiKey(keyInput);
    setStatusMessage('Anahtar yalnızca bu tarayıcıya kaydedildi.');
    onSaved?.();
    setTimeout(onClose, 700);
  };

  const handleClear = () => {
    clearGeminiKey();
    setKeyInput('');
    setStatusMessage('Kayıtlı anahtar silindi.');
    onSaved?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Gemini API Anahtarı</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
          >
            Kapat
          </button>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-gray-600">
          Anahtarınız hiçbir sunucuya gönderilmez; yalnızca kendi cihazınızdaki tarayıcı hafızasında
          (localStorage) saklanır. Ücretsiz anahtar almak için{' '}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-emerald-700 underline"
          >
            Google AI Studio
          </a>{' '}
          sayfasını kullanabilirsiniz.
        </p>

        <input
          type="password"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          placeholder="AIzaSy..."
          className="mb-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
        />

        {statusMessage && (
          <p className="mb-3 text-xs font-medium text-emerald-700">{statusMessage}</p>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            Anahtarı Sil
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}
