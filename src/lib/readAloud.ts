import { useCallback, useEffect, useRef, useState } from "react";

/** Reading aloud uses the browser's own voices (Web Speech API): no key, no network, works offline. */
export const canReadAloud = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

export const RATES = [0.75, 1, 1.25, 1.5] as const;
const RATE_KEY = "scriptorian.readAloudRate";

/** The word (as split by the reader: odd indexes of `splitVerse`) that starts at or before `char`. */
export function wordAt(text: string, char: number): number | undefined {
  const parts = splitVerse(text);
  let at = 0;
  let found: number | undefined;
  for (let i = 0; i < parts.length; i++) {
    if (at > char) break;
    if (i % 2 === 1) found = i;
    at += parts[i].length;
  }
  return found;
}

/** A verse split into words (odd indexes) and the spaces and punctuation between them. */
export function splitVerse(text: string): string[] {
  return text.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/);
}

/** An English voice, preferring the system's default and natural-sounding ones. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  return voices.find((v) => /natural|enhanced|premium/i.test(v.name)) ?? voices.find((v) => v.default) ?? voices[0];
}

export type ReadAloud = {
  /** The verse being read (1-based), or null when not reading. */
  verse: number | null;
  /** The word being read in that verse (odd index of `splitVerse`), when the voice reports it. */
  word: number | undefined;
  paused: boolean;
  rate: number;
  start: (from?: number) => void;
  toggle: () => void;
  stop: () => void;
  skip: (by: number) => void;
  setRate: (r: number) => void;
};

/** Reads a chapter's verses aloud one by one, reporting the verse and word being spoken. */
export function useReadAloud(verses: string[], prefix?: (verse: number) => string): ReadAloud {
  const [verse, setVerse] = useState<number | null>(null);
  const [word, setWord] = useState<number>();
  const [paused, setPaused] = useState(false);
  const [rate, setRateState] = useState(() => Number(localStorage.getItem(RATE_KEY)) || 1);
  // Each run gets an id, so events from a cancelled utterance can't move the reader.
  const run = useRef(0);
  const state = useRef({ verses, rate, prefix });
  state.current = { verses, rate, prefix };

  const speak = useCallback((v: number, id: number) => {
    const { verses, rate, prefix } = state.current;
    if (v < 1 || v > verses.length) {
      setVerse(null);
      setWord(undefined);
      return;
    }
    const text = verses[v - 1];
    const lead = prefix?.(v) ?? "";
    const u = new SpeechSynthesisUtterance(lead + text);
    u.rate = rate;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-US";
    u.onboundary = (e) => {
      if (run.current !== id || e.name !== "word") return;
      setWord(wordAt(text, e.charIndex - lead.length));
    };
    u.onend = () => run.current === id && speak(v + 1, id);
    u.onerror = (e) => {
      if (run.current !== id || e.error === "interrupted" || e.error === "canceled") return;
      setVerse(null);
    };
    setVerse(v);
    setWord(undefined);
    speechSynthesis.speak(u);
  }, []);

  const begin = useCallback(
    (from: number) => {
      const id = ++run.current;
      speechSynthesis.cancel();
      setPaused(false);
      speak(from, id);
    },
    [speak],
  );

  const stop = useCallback(() => {
    run.current++;
    if (canReadAloud) speechSynthesis.cancel();
    setVerse(null);
    setWord(undefined);
    setPaused(false);
  }, []);

  const toggle = useCallback(() => {
    if (paused) speechSynthesis.resume();
    else speechSynthesis.pause();
    setPaused(!paused);
  }, [paused]);

  const setRate = useCallback(
    (r: number) => {
      setRateState(r);
      state.current.rate = r;
      localStorage.setItem(RATE_KEY, String(r));
      if (verse) begin(verse); // a new rate takes effect from the verse being read
    },
    [verse, begin],
  );

  // Stop when the chapter changes or the page closes.
  useEffect(() => stop, [verses, stop]);

  return {
    verse,
    word,
    paused,
    rate,
    start: (from = 1) => begin(from),
    toggle,
    stop,
    skip: (by) => verse && begin(Math.min(Math.max(verse + by, 1), verses.length)),
    setRate,
  };
}
