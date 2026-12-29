import { Check, Loader2, RotateCcw } from "lucide-react";
import { useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { useMotion } from "@/lib/motion";
import { ProgressBar } from "@/components/portal-kit";

interface DemoFunction {
  name: string;
  x: number;
  y: number;
  /** Tick at which writing starts, is sent back (optional), and is accepted. */
  start: number;
  rewrite?: number;
  done: number;
}

/** In writing order: the smallest functions first, their callers after them. */
const FUNCTIONS: DemoFunction[] = [
  { name: "findUserByEmail", x: 104, y: 196, start: 1, done: 3 },
  { name: "verifyPassword", x: 225, y: 268, start: 2, done: 4 },
  { name: "recordFailedAttempt", x: 534, y: 196, start: 3, done: 5 },
  { name: "createSession", x: 415, y: 268, start: 4, done: 6 },
  { name: "login", x: 320, y: 112, start: 7, rewrite: 9, done: 11 },
  { name: "loginRoute", x: 320, y: 32, start: 12, done: 14 },
];
const LAST_TICK = 14;
const HOLD_TICKS = 5;

type Phase = "waiting" | "writing" | "rewriting" | "done";

function phaseAt(fn: DemoFunction, tick: number): Phase {
  if (tick >= fn.done) return "done";
  if (fn.rewrite !== undefined && tick >= fn.rewrite) return "rewriting";
  return tick >= fn.start ? "writing" : "waiting";
}

const BOX: Record<Phase, string> = {
  waiting: "fill-surface stroke-line-strong/50",
  writing: "fill-accent-soft stroke-accent",
  rewriting: "fill-warn-soft stroke-warn",
  done: "fill-surface stroke-ok",
};

/** Example run: call graph and job list driven by one clock. */
export function BottomUpDemo() {
  const { pick } = useLanguage();
  const moving = useMotion();
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!inView || !moving) return;
    const timer = setInterval(() => setTick((t) => (t >= LAST_TICK + HOLD_TICKS ? 0 : t + 1)), 650);
    return () => clearInterval(timer);
  }, [inView, moving]);

  const now = moving ? tick : LAST_TICK;
  const login = FUNCTIONS[4]!;
  const doneCount = FUNCTIONS.filter((fn) => phaseAt(fn, now) === "done").length;
  const labels: Record<Phase, string> = {
    waiting: pick("Waiting", "Đang chờ"),
    writing: pick("Writing", "Đang viết"),
    rewriting: pick("Rewriting", "Viết lại"),
    done: pick("Matches the code", "Khớp với code"),
  };

  return (
    <figure ref={ref}>
      <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="hidden items-center border-r border-line p-6 lg:flex">
          <svg viewBox="0 0 640 300" className="w-full" aria-hidden="true">
            {FUNCTIONS.filter((fn) => fn !== login).map((fn) => {
              const caller = fn.y < login.y;
              const [from, to] = caller ? [login, fn] : [fn, login];
              const d = `M${from.x} ${from.y - 18}C${from.x} ${from.y - 60} ${to.x} ${to.y + 60} ${to.x} ${to.y + 18}`;
              const feeding = phaseAt(from, now) === "done";
              const reading = ["writing", "rewriting"].includes(phaseAt(to, now));
              return (
                <g key={fn.name} fill="none" strokeWidth="1.5">
                  <path d={d} className={feeding ? "stroke-ok" : "stroke-line-strong/50"} />
                  {reading && <path d={d} strokeWidth="3" className="travel stroke-accent" />}
                </g>
              );
            })}
            {FUNCTIONS.map((fn) => {
              const width = fn.name.length * 8.4 + 26;
              return (
                <g key={fn.name}>
                  <rect
                    x={fn.x - width / 2}
                    y={fn.y - 18}
                    width={width}
                    height="36"
                    strokeWidth="1.5"
                    className={`transition-colors duration-300 ${BOX[phaseAt(fn, now)]}`}
                  />
                  <text
                    x={fn.x}
                    y={fn.y + 5}
                    textAnchor="middle"
                    className="fill-ink font-mono text-[14px]"
                  >
                    {fn.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="min-w-0">
          <div className="border-b border-line p-5">
            <div className="mb-3 flex justify-between gap-3 text-sm">
              <span className="font-medium">{pick("Functions documented", "Hàm đã có tài liệu")}</span>
              <span className="font-mono tabular-nums">
                {doneCount}/{FUNCTIONS.length}
              </span>
            </div>
            <ProgressBar
              percent={(doneCount / FUNCTIONS.length) * 100}
              label={pick("Example progress", "Tiến độ ví dụ")}
            />
          </div>
          <ul>
            {FUNCTIONS.map((fn) => {
              const phase = phaseAt(fn, now);
              return (
                <li
                  key={fn.name}
                  className="flex h-11 items-center justify-between gap-3 border-t border-line px-5 first:border-t-0"
                >
                  <span className="truncate font-mono text-[13px]">{fn.name}</span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 text-[13px] transition-colors duration-300 ${
                      { waiting: "text-faint", writing: "text-accent", rewriting: "text-warn", done: "text-ok" }[phase]
                    }`}
                  >
                    {phase === "writing" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    {phase === "rewriting" && <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                    {phase === "done" && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {labels[phase]}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <figcaption className="border-t border-line px-5 py-3 text-[13px] text-faint">
        {pick(
          "Example run, not live data. login is sent back once because it cited a name that does not exist.",
          "Lượt chạy minh họa, không phải dữ liệu thật. login bị trả lại một lần vì nhắc tới tên không tồn tại."
        )}
      </figcaption>
    </figure>
  );
}
