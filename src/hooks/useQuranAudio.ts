import { useCallback, useEffect, useRef, useState } from 'react';

export interface QuranAudioState {
  playingAyah: number | null;
  loadingAyah: number | null;
  errorAyah: number | null;
  togglePlay: (globalAyahNumber: number) => void;
  stop: () => void;
}

export function useQuranAudio(): QuranAudioState {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);
  const [playingAyah, setPlayingAyah] = useState<number | null>(null);
  const [loadingAyah, setLoadingAyah] = useState<number | null>(null);
  const [errorAyah, setErrorAyah] = useState<number | null>(null);

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingAyah(null);
    setLoadingAyah(null);
  }, []);

  const togglePlay = useCallback(
    (globalAyahNumber: number) => {
      setErrorAyah(null);

      if (playingAyah === globalAyahNumber || loadingAyah === globalAyahNumber) {
        stop();
        return;
      }

      requestIdRef.current += 1;
      const reqId = requestIdRef.current;

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }

      const audio = audioRef.current;
      audio.pause();
      audio.src = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyahNumber}.mp3`;
      audio.preload = 'auto';

      setLoadingAyah(globalAyahNumber);
      setPlayingAyah(null);

      audio.oncanplay = () => {
        if (requestIdRef.current !== reqId) return;
        setLoadingAyah(null);
      };

      audio.onended = () => {
        if (requestIdRef.current !== reqId) return;
        setPlayingAyah(null);
        setLoadingAyah(null);
      };

      audio.onerror = () => {
        if (requestIdRef.current !== reqId) return;
        setLoadingAyah(null);
        setPlayingAyah(null);
        setErrorAyah(globalAyahNumber);
      };

      void audio
        .play()
        .then(() => {
          if (requestIdRef.current !== reqId) return;
          setLoadingAyah(null);
          setPlayingAyah(globalAyahNumber);
        })
        .catch(() => {
          if (requestIdRef.current !== reqId) return;
          setLoadingAyah(null);
          setPlayingAyah(null);
          setErrorAyah(globalAyahNumber);
        });
    },
    [playingAyah, loadingAyah, stop]
  );

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  return { playingAyah, loadingAyah, errorAyah, togglePlay, stop };
}
