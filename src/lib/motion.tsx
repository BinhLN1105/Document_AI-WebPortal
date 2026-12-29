import { animate, motion, MotionConfig, useInView } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const EVENT = "codedoc:motion";
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    media.removeEventListener("change", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

const isMoving = () =>
  !window.matchMedia(QUERY).matches && document.documentElement.dataset.motion !== "off";

/** False when the visitor prefers reduced motion or paused the page. */
export function useMotion(): boolean {
  return useSyncExternalStore(subscribe, isMoving);
}

export function setMotionPaused(paused: boolean): void {
  document.documentElement.dataset.motion = paused ? "off" : "on";
  window.dispatchEvent(new Event(EVENT));
}

/** Shared easing, and one switch that turns every Motion animation off. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const moving = useMotion();
  return (
    <MotionConfig
      reducedMotion={moving ? "never" : "always"}
      skipAnimations={!moving}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </MotionConfig>
  );
}

/** Fades content up the first time it scrolls into view. */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  /** Milliseconds. */
  delay?: number;
  className?: string;
}) {
  const moving = useMotion();
  return (
    <motion.div
      className={className}
      initial={moving ? { opacity: 0, y: 20 } : false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ duration: 0.6, delay: delay / 1000 }}
    >
      {children}
    </motion.div>
  );
}

const SCRAMBLE = "{}[]()<>/=+*#;:";

/** Text that resolves out of code symbols once visible. Screen readers get the final text. */
export function Decode({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const moving = useMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (!inView || !moving) {
      setShown(text);
      return;
    }
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const settled = step * 0.75;
      setShown(
        Array.from(text, (ch, i) =>
          ch === " " || i < settled
            ? ch
            : SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)]
        ).join("")
      );
      if (settled >= text.length) clearInterval(timer);
    }, 35);
    return () => clearInterval(timer);
  }, [text, inView, moving]);

  return (
    <span ref={ref}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </span>
  );
}

/** Types each phrase, holds it, then moves to the next. */
export function useTypewriter(phrases: string[], active: boolean): string {
  const [state, setState] = useState({ phrase: 0, chars: 0 });
  const current = phrases[state.phrase % phrases.length] ?? "";

  useEffect(() => {
    if (!active) return;
    const done = state.chars >= current.length;
    const timer = setTimeout(
      () =>
        setState((s) =>
          done ? { phrase: s.phrase + 1, chars: 0 } : { ...s, chars: s.chars + 1 }
        ),
      done ? 1900 : 45
    );
    return () => clearTimeout(timer);
  }, [active, state, current]);

  return active ? current.slice(0, state.chars) : (phrases[0] ?? "");
}

/** Counts from the previously shown number to the new one. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const moving = useMotion();
  const [shown, setShown] = useState(moving ? 0 : value);
  const shownRef = useRef(shown);

  useEffect(() => {
    const controls = animate(shownRef.current, value, {
      duration: moving ? 0.7 : 0,
      ease: "easeOut",
      onUpdate: (n) => {
        shownRef.current = Math.round(n);
        setShown(shownRef.current);
      },
    });
    return () => controls.stop();
  }, [value, moving]);

  return <>{format(shown)}</>;
}
