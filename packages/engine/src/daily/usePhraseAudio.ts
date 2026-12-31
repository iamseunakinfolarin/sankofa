import { useCallback, useEffect, useRef, useState } from 'react';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { localAudio } from '../device/audioFile';

let modeSet = false;

/**
 * Plays native-speaker recordings, one at a time. `playing` is the key of the
 * recording being played; `failed` is the key of one that could not be loaded.
 */
export function useRecordings(): { playing: string | null; failed: string | null; play: (audioKey: string) => void } {
  const mediaBaseUrl = useApp().backend.mediaBaseUrl;
  const player = useRef<AudioPlayer | null>(null);
  const request = useRef(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(
    () => () => {
      request.current++;
      player.current?.remove();
      player.current = null;
    },
    [],
  );

  const play = useCallback(
    (audioKey: string) => {
      const url = mediaUrl(mediaBaseUrl, audioKey);
      if (!url) return;
      const mine = ++request.current;
      setFailed(null);
      setPlaying(audioKey);
      void (async () => {
        try {
          if (!modeSet) {
            modeSet = true;
            // A learner who taps "Say it" wants to hear it, even with the phone's silent switch on.
            await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
          }
          const uri = await localAudio(url, audioKey);
          if (mine !== request.current) return;
          if (!player.current) {
            player.current = createAudioPlayer(null, { updateInterval: 100 });
            player.current.addListener('playbackStatusUpdate', (status) => {
              if (status.didJustFinish) setPlaying(null);
            });
          }
          player.current.replace({ uri });
          await player.current.seekTo(0).catch(() => {});
          player.current.play();
        } catch {
          if (mine !== request.current) return;
          setPlaying(null);
          setFailed(audioKey);
        }
      })();
    },
    [mediaBaseUrl],
  );

  return { playing, failed, play };
}
