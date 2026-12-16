import { useCallback, useEffect, useRef, useState } from 'react';
import './IntroPreloader.css';

export const INTRO_STORAGE_KEY = 'cipher_intro_seen';

const INTRO_WORDS = [
  { text: 'DECODE', accent: false },
  { text: 'DEFEND', accent: false },
  { text: 'BREACH', accent: true },
  { text: 'ENCRYPT', accent: true },
  { text: 'SECURE', accent: false },
  { text: 'EVOLVE', accent: true },
];

const WORD_ENTER_MS = 175;
const WORD_EXIT_MS = 65;
const LOGO_HOLD_MS = 460;
const LOGO_EXIT_MS = 80;
const TAGLINE_HOLD_MS = 570;
const OVERLAY_FADE_MS = 450;
// Total duration: 6 * 240 + 540 + 570 + 450 = 3000ms (3.0s)

function markIntroSeen() {
  try {
    sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
}

export function hasSeenIntro() {
  try {
    return sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function IntroPreloader({ forcePlay = false, onComplete }) {
  const [visible, setVisible] = useState(() => forcePlay || !hasSeenIntro());
  const [stage, setStage] = useState('words'); // 'words' | 'logo' | 'tagline' | 'fading' | 'done'
  const [wordIndex, setWordIndex] = useState(0);
  const [phase, setPhase] = useState('in'); // 'in' | 'out'

  const timersRef = useRef([]);
  const hasSkippedRef = useRef(false);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn, delayMs) => {
    const id = setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const finishIntro = useCallback(() => {
    markIntroSeen();
    setStage('done');
    setVisible(false);
    onComplete?.();
  }, [onComplete]);

  const startFadeOut = useCallback(() => {
    if (hasSkippedRef.current) return;
    hasSkippedRef.current = true;
    clearAllTimers();
    markIntroSeen();
    setStage('fading');
    schedule(finishIntro, OVERLAY_FADE_MS);
  }, [clearAllTimers, finishIntro, schedule]);

  useEffect(() => {
    if (!visible) {
      onComplete?.();
      return undefined;
    }

    hasSkippedRef.current = false;
    setStage('words');
    setWordIndex(0);
    setPhase('in');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setStage('logo');
      schedule(() => setStage('tagline'), 700);
      schedule(() => startFadeOut(), 1600);
      return clearAllTimers;
    }

    let elapsed = 0;

    INTRO_WORDS.forEach((_, idx) => {
      const enterAt = elapsed;
      const exitAt = enterAt + WORD_ENTER_MS;

      schedule(() => {
        setStage('words');
        setWordIndex(idx);
        setPhase('in');
      }, enterAt);

      schedule(() => {
        setPhase('out');
      }, exitAt);

      elapsed = exitAt + WORD_EXIT_MS;
    });

    // Two-part logo reveal: CIPHER (white) + CLUB (crimson)
    schedule(() => {
      setStage('logo');
      setPhase('in');
    }, elapsed);

    schedule(() => {
      setPhase('out');
    }, elapsed + LOGO_HOLD_MS);

    elapsed += LOGO_HOLD_MS + LOGO_EXIT_MS;

    // Two-line payoff tagline: OWN THE / CODE.
    schedule(() => {
      setStage('tagline');
      setPhase('in');
    }, elapsed);

    elapsed += TAGLINE_HOLD_MS;

    // Fade out entire black overlay
    schedule(() => {
      startFadeOut();
    }, elapsed);

    return clearAllTimers;
  }, [visible, forcePlay, schedule, clearAllTimers, startFadeOut, onComplete]);

  useEffect(() => {
    if (!visible) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        startFadeOut();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, startFadeOut]);

  if (!visible || stage === 'done') {
    return null;
  }

  const currentWord = INTRO_WORDS[wordIndex];
  const isFading = stage === 'fading';

  return (
    <div
      className={`intro-overlay ${isFading ? 'intro-overlay--fading' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Cipher Club intro animation. Click or press Escape to skip."
      onClick={startFadeOut}
    >
      <div className="intro-stage" aria-live="polite">
        {stage === 'words' && currentWord && (
          <span
            key={`word-${wordIndex}`}
            className={`intro-word ${
              currentWord.accent ? 'intro-word--red' : 'intro-word--white'
            } intro-anim--${phase}`}
          >
            {currentWord.text}
          </span>
        )}

        {stage === 'logo' && (
          <div key="club-logo" className={`intro-logo intro-anim--${phase}`}>
            <span className="intro-word--white">CIPHER</span>
            <span className="intro-word--red">CLUB</span>
          </div>
        )}

        {(stage === 'tagline' || stage === 'fading') && (
          <div key="club-tagline" className="intro-tagline intro-anim--in">
            <span className="intro-tagline__line intro-word--white">OWN THE</span>
            <span className="intro-tagline__line intro-word--red">CODE.</span>
          </div>
        )}
      </div>

      <button
        type="button"
        className="intro-skip"
        onClick={(event) => {
          event.stopPropagation();
          startFadeOut();
        }}
      >
        <span className="intro-skip__desktop">CLICK TO SKIP</span>
        <span className="intro-skip__touch">TAP TO SKIP</span>
      </button>
    </div>
  );
}
