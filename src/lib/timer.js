import { useCallback, useEffect, useState } from 'react';

const KEY = 'home_timer';
const FRESH = { minutes: 15, endsAt: 0, left: 15 * 60000, done: false };

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && Number.isFinite(saved.left) && Number.isFinite(saved.endsAt) && Number.isFinite(saved.minutes) ? saved : FRESH;
  } catch { return FRESH; }
}

// Browsers allow sound only after a click, so it is made ready when the timer is started.
let sound;
function beep() {
  if (!sound) return;
  for (let i = 0; i < 6; i++) {
    const [tone, volume, at] = [sound.createOscillator(), sound.createGain(), sound.currentTime + i * 0.5];
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.25, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
    tone.connect(volume).connect(sound.destination);
    tone.start(at);
    tone.stop(at + 0.36);
  }
}

// Lives in App, so the timer goes on while another page is open. The end time is kept, so a refresh does not stop it.
export function useTimer(onDone) {
  const [timer, setTimer] = useState(read);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(timer)); } catch { /* storage is optional */ } }, [timer]);
  useEffect(() => {
    if (!timer.endsAt) return undefined;
    const wait = setTimeout(() => {
      setTimer(t => ({ ...t, endsAt: 0, left: 0, done: true }));
      beep();
      onDone(timer.minutes);
    }, Math.max(0, timer.endsAt - Date.now()));
    return () => clearTimeout(wait);
  }, [timer.endsAt, timer.minutes, onDone]);

  const set = useCallback(minutes => setTimer({ minutes, endsAt: 0, left: minutes * 60000, done: false }), []);
  const start = () => {
    try { sound ??= new AudioContext(); sound.resume(); } catch { /* the timer works without sound */ }
    setTimer(t => ({ ...t, endsAt: Date.now() + (t.left || t.minutes * 60000), done: false }));
  };
  const pause = () => setTimer(t => ({ ...t, endsAt: 0, left: Math.max(1000, t.endsAt - Date.now()) }));
  return { ...timer, set, start, pause, reset: () => set(timer.minutes) };
}
