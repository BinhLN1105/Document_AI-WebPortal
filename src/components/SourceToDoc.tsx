import { Ban, Check } from "lucide-react";
import { useInView, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { useMotion } from "@/lib/motion";

const CODE = [
  "export async function login(email, password) {",
  "  const user = await findUserByEmail(email);",
  "  if (!user) {",
  '    throw new AuthError("INVALID_LOGIN");',
  "  }",
  "",
  "  const matches = await verifyPassword(password, user.hash);",
  "  if (!matches) {",
  "    await recordFailedAttempt(user.id);",
  '    throw new AuthError("INVALID_LOGIN");',
  "  }",
  "",
  "  return createSession(user.id);",
  "}",
];

/** Code lines and claims share one height so the connectors can be drawn without measuring. */
const LINE_HEIGHT = 28;
const HEIGHT = CODE.length * LINE_HEIGHT;
const CLAIM_COUNT = 4;

interface Claim {
  text: string;
  /** First and last code line (1-based); null when the cited name does not exist. */
  lines: [number, number] | null;
}

export function SourceToDoc() {
  const { pick } = useLanguage();
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const moving = useMotion();
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  const playing = inView && moving && !touched;

  // Walks through the claims until the visitor picks one.
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setActive((i) => (i + 1) % CLAIM_COUNT), 2800);
    return () => clearInterval(timer);
  }, [playing]);

  function select(index: number) {
    setTouched(true);
    setActive(index);
  }

  const claims: Claim[] = [
    {
      text: pick(
        "Looks up the account by email and rejects the login if there is none.",
        "Tìm tài khoản theo email, không có thì từ chối đăng nhập."
      ),
      lines: [2, 5],
    },
    {
      text: pick(
        "Checks the password and records every failed attempt.",
        "Kiểm tra mật khẩu và ghi lại mỗi lần nhập sai."
      ),
      lines: [7, 11],
    },
    {
      text: pick(
        "Returns a new session when both checks pass.",
        "Trả về phiên đăng nhập mới khi cả hai bước đều đúng."
      ),
      lines: [13, 13],
    },
    {
      text: pick(
        "Sends a greeting with sendWelcomeEmail().",
        "Gửi lời chào bằng sendWelcomeEmail()."
      ),
      lines: null,
    },
  ];

  const claimHeight = HEIGHT / claims.length;
  const activeLines = claims[active]?.lines ?? null;

  return (
    <figure ref={ref}>
      <div className="framed border border-line bg-surface lg:grid lg:grid-cols-[minmax(0,1.35fr)_5rem_minmax(0,1fr)]">
        <div className="min-w-0 bg-code text-code-ink">
          <p className="flex h-11 items-center bg-code-raised px-4 font-mono text-[13px]">
            src/auth/login.ts
          </p>
          <pre
            tabIndex={0}
            aria-label={pick("Example source code", "Code ví dụ")}
            className="overflow-x-auto font-mono text-[13px]"
          >
            <code className="block w-max min-w-full">
              {CODE.map((line, i) => {
                const n = i + 1;
                const lit = activeLines !== null && n >= activeLines[0] && n <= activeLines[1];
                return (
                  <span
                    key={n}
                    style={{
                      height: LINE_HEIGHT,
                      lineHeight: `${LINE_HEIGHT}px`,
                      transitionDelay: lit ? `${(n - (activeLines?.[0] ?? n)) * 60}ms` : "0ms",
                    }}
                    className={`flex border-l-[3px] pr-4 transition-colors duration-300 ${
                      lit ? "border-code-accent bg-white/10" : "border-transparent"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-11 shrink-0 pr-4 text-right select-none ${
                        lit ? "text-code-ink" : "text-code-faint"
                      }`}
                    >
                      {n}
                    </span>
                    <span className="whitespace-pre">{line}</span>
                  </span>
                );
              })}
            </code>
          </pre>
        </div>

        <svg
          aria-hidden="true"
          viewBox={`0 0 80 ${HEIGHT}`}
          width="80"
          height={HEIGHT}
          className="mt-11 hidden lg:block"
        >
          {claims.map((claim, i) => {
            const to = claimHeight * (i + 0.5);
            const on = active === i;
            if (!claim.lines) {
              return (
                <g
                  key={i}
                  className={`stroke-bad transition-opacity duration-150 ${on ? "" : "opacity-45"}`}
                  strokeWidth={on ? 2.5 : 1.5}
                  strokeLinecap="round"
                >
                  <path d={`M80 ${to}H44`} strokeDasharray="4 5" />
                  <path d={`M30 ${to - 5}l10 10M40 ${to - 5}l-10 10`} />
                </g>
              );
            }
            const [first, last] = claim.lines;
            const top = (first - 1) * LINE_HEIGHT + 4;
            const bottom = last * LINE_HEIGHT - 4;
            const from = (top + bottom) / 2;
            const curve = `M6 ${from}C44 ${from} 40 ${to} 80 ${to}`;
            return (
              <g key={i} fill="none" strokeLinecap="round">
                <path d={`M6 ${top}V${bottom}${curve}`} strokeWidth="1.5" className="stroke-line-strong/60" />
                {on && (
                  <g className="stroke-accent">
                    <path d={`M6 ${top}V${bottom}`} strokeWidth="2.5" />
                    <motion.path
                      d={curve}
                      strokeWidth="2.5"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.5 }}
                    />
                    <path d={curve} strokeWidth="5" className="travel" />
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        <div className="min-w-0 lg:border-l lg:border-line">
          <p className="flex h-11 items-center border-b border-line px-4 text-sm font-medium">
            {pick("Generated documentation", "Tài liệu sinh ra")}
          </p>
          <ul>
            {claims.map((claim, i) => {
              const on = active === i;
              const Icon = claim.lines ? Check : Ban;
              return (
                <li key={i} className="border-t border-line first:border-t-0 lg:h-[98px]">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => select(i)}
                    onFocus={() => select(i)}
                    onMouseEnter={() => select(i)}
                    className={`flex h-full w-full cursor-pointer flex-col justify-center gap-1 px-4 py-3 text-left transition-colors duration-150 focus-visible:-outline-offset-2 lg:py-0 ${
                      on ? (claim.lines ? "bg-accent-soft" : "bg-bad-soft") : ""
                    }`}
                  >
                    <span
                      className={`text-sm leading-5 ${
                        claim.lines ? "" : "line-through decoration-bad"
                      }`}
                    >
                      {claim.text}
                    </span>
                    <span
                      className={`flex items-start gap-1.5 text-[13px] leading-[18px] font-medium ${
                        claim.lines ? "text-ok" : "text-bad"
                      }`}
                    >
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {claim.lines
                        ? claim.lines[0] === claim.lines[1]
                          ? pick(`Matches line ${claim.lines[0]}`, `Khớp dòng ${claim.lines[0]}`)
                          : pick(
                              `Matches lines ${claim.lines[0]}–${claim.lines[1]}`,
                              `Khớp dòng ${claim.lines[0]}–${claim.lines[1]}`
                            )
                        : pick(
                            "This name is not in the code, so the AI must rewrite",
                            "Tên này không có trong code, AI phải viết lại"
                          )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-[13px] text-faint">
        {pick(
          "Example. Select a sentence to see the code behind it.",
          "Ví dụ minh họa. Chọn một câu để xem đoạn code tương ứng."
        )}
      </figcaption>
    </figure>
  );
}
