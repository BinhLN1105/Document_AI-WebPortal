import { AnimatePresence, motion, useScroll, useSpring, useTransform } from "framer-motion";
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Database,
  GitBranch,
  KeyRound,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { InteractiveConstellationBg } from "../components/InteractiveConstellationBg";
import { InteractivePipelineShowcase } from "../components/InteractivePipelineShowcase";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { API_BASE_URL } from "../lib/api";
import { useLanguage } from "../lib/i18n";

interface LandingPageProps {
  onOpenAuth: (mode: "signin" | "signup") => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

type SnippetTab = "curl" | "ts" | "response";

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { pick } = useLanguage();
  const [snippetTab, setSnippetTab] = useState<SnippetTab>("curl");
  const [copied, setCopied] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const heroRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 30, restDelta: 0.001 });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const showcaseY = useTransform(heroScroll, [0, 1], [0, -20]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const features = [
    {
      title: pick("Five-language Tree-sitter AST", "Phân tích Tree-sitter AST 5 ngôn ngữ"),
      desc: pick(
        "Parse TypeScript, JavaScript, Python, Java, and C# into an exact call graph with function signatures, cyclomatic complexity, and feature clusters.",
        "Phân tích sâu TypeScript, JavaScript, Python, Java và C#. Trích xuất chính xác chữ ký hàm, đồ thị gọi hàm, độ phức tạp vòng và gom cụm tính năng."
      ),
      icon: Code2,
      span: "md:col-span-2",
    },
    {
      title: pick("Bottom-up topological waves", "Xử lý Bottom-Up theo tầng tô-pô"),
      desc: pick(
        "Resolve cycles with Tarjan SCC and summarize leaf functions first so every caller inherits verified child context.",
        "Nén chu trình bằng Tarjan SCC và chạy song song từ hàm lá lên hàm cha để ngữ cảnh hàm con luôn đầy đủ trước khi viết tài liệu cha."
      ),
      icon: Layers,
      span: "md:col-span-1",
    },
    {
      title: pick("Zero-hallucination verification", "Kiểm duyệt chống bịa hàm 0%"),
      desc: pick(
        "Cross-check every cited symbol against the real AST code map, scan for prompt leakage, and compile Mermaid diagrams before saving.",
        "Đối chiếu từng định danh AI nhắc tới với Code Map AST thật, quét rò rỉ prompt và biên dịch sơ đồ Mermaid bằng parser thật trước khi lưu."
      ),
      icon: ShieldCheck,
      span: "md:col-span-1",
    },
    {
      title: pick("Hashed multi-tenant API keys", "Cấp phát khóa API đa khách hàng"),
      desc: pick(
        "Issue show-once service, sandbox, and read-only keys stored strictly as SHA-256 hashes with per-key rate limits and daily job quotas.",
        "Cấp phát khóa service, sandbox và read-only chỉ hiển thị một lần. Lưu băm SHA-256 kèm rate-limit và hạn mức job riêng cho từng client."
      ),
      icon: KeyRound,
      span: "md:col-span-1",
    },
    {
      title: pick("Live RAM progress and ETag cache", "Tiến độ thời gian thực và ETag 304"),
      desc: pick(
        "Serve live percentage updates from memory with zero database polling and return HTTP 304 Not Modified for unchanged completed jobs.",
        "Đọc tiến độ phần trăm trực tiếp từ RAM không tốn truy vấn DB, hỗ trợ If-None-Match trả 304 Not Modified và tái sử dụng cache theo commit SHA."
      ),
      icon: Zap,
      span: "md:col-span-1",
    },
    {
      title: pick("Graceful shutdown and dual storage", "Đóng tiến trình an toàn và lưu trữ kép"),
      desc: pick(
        "Drain active jobs safely on container restart while mirroring results across local storage and Supabase backup for automatic recovery.",
        "Tự dọn job đang chạy an toàn khi nhận SIGTERM/SIGINT, lưu song song đĩa cục bộ và Supabase để tự phục hồi khi thiếu file."
      ),
      icon: Database,
      span: "md:col-span-2",
    },
  ];

  const quickstartSteps = [
    {
      n: "1",
      title: pick("Issue an API key in the console", "Khởi tạo API Key trên Portal"),
      body: pick(
        "Pick a service, sandbox, or read-only scope with dedicated request rate limits and daily quotas.",
        "Chọn loại khóa service, sandbox hoặc readonly với giới hạn tốc độ và quota ngày riêng biệt."
      ),
    },
    {
      n: "2",
      title: pick("Trigger POST /api/v1/docs/analyze", "Gửi POST /api/v1/docs/analyze"),
      body: pick(
        "Receive HTTP 202 Accepted with a job ID immediately. Analyze the full repository or pass changed_files for incremental updates.",
        "Nhận ngay HTTP 202 Accepted kèm job_id. Hỗ trợ phân tích toàn bộ repo hoặc truyền changed_files để cập nhật cục bộ."
      ),
    },
    {
      n: "3",
      title: pick("Poll progress and consume verified docs", "Theo dõi tiến độ và nhận tài liệu"),
      body: pick(
        "Track stage progress from RAM while running, then retrieve structured code_map, Markdown, and validated Mermaid diagrams.",
        "Đọc tiến độ thời gian thực khi đang chạy, sau đó nhận đủ code_map, tài liệu Markdown và sơ đồ Mermaid hợp lệ."
      ),
    },
  ];

  const snippets: Record<SnippetTab, string> = {
    curl: `curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: docai_live_YOUR_API_KEY" \\
  -d '{
    "repo_url": "https://github.com/org/awesome-service",
    "branch": "main",
    "commit_sha": null,
    "changed_files": [],
    "granularity": "node"
  }'`,
    ts: `const res = await fetch("${API_BASE_URL}/api/v1/docs/analyze", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": process.env.CODEDOC_API_KEY!,
  },
  body: JSON.stringify({
    repo_url: "https://github.com/org/awesome-service",
    branch: "main",
    granularity: "node",
  }),
});

const { job_id } = await res.json();
// Poll realtime progress: GET /api/v1/docs/jobs/\${job_id}`,
    response: `{
  "job_id": "doc_job_1798348821626_3efb43",
  "status": "processing",
  "progress": {
    "percent": 62,
    "stage": "generating_docs",
    "message": "Generating AI documentation (12/20 batches)",
    "completed_steps": 12,
    "total_steps": 20,
    "elapsed_seconds": 48
  }
}`,
  };

  function handleCardPointerMove(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  function handleCopySnippet() {
    void navigator.clipboard.writeText(snippets[snippetTab]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const roles = [
    {
      name: "Admin",
      desc: pick(
        "Issue production service keys, configure per-key quotas, promote accounts, and inspect audit logs.",
        "Cấp Service Key production, điều chỉnh hạn mức, duyệt nâng quyền tài khoản và xem Audit Logs."
      ),
    },
    {
      name: "Developer",
      desc: pick(
        "Create sandbox and read-only keys, monitor analysis runs, and inspect generated Markdown in the playground.",
        "Tạo Sandbox và Read-only Key, theo dõi tiến độ job và kiểm thử trực tiếp trên API Playground."
      ),
    },
    {
      name: "Viewer",
      desc: pick(
        "Default least-privilege role for new signups. Read-only personal visibility until approved by an admin.",
        "Vai trò mặc định cho tài khoản mới. Chỉ xem dữ liệu cá nhân, không tạo key cho tới khi được Admin duyệt."
      ),
    },
  ];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0F1117] text-slate-100">
      {/* Subtle Top Scroll Progress */}
      <motion.div
        style={{ scaleX }}
        className="fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-[#3ECF8E]"
      />

      {/* Full-Bleed Architectural Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="bg-hero-glow absolute inset-0" />
        <div className="bg-studio-grid absolute inset-0 [mask-image:radial-gradient(ellipse_85%_60%_at_50%_0%,#000_55%,transparent_100%)]" />
      </div>
      <InteractiveConstellationBg />

      {/* Borderless Header at y = 0, Clean Surface Separation on Scroll */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? "border-b border-white/[0.09] bg-[#0F1117]/88 backdrop-blur-md"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#" className="group flex items-center gap-2.5 text-base font-bold tracking-tight text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.14] bg-[#161A23] transition-colors group-hover:border-[#3ECF8E]/50">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M9 7L4 12L9 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M15 7L20 12L15 17" stroke="#3ECF8E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>CodeDoc</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
            <a href="#pipeline" className="transition-colors hover:text-white">
              {pick("Pipeline", "Quy trình")}
            </a>
            <a href="#features" className="transition-colors hover:text-white">
              {pick("Architecture", "Kiến trúc")}
            </a>
            <a href="#quickstart" className="transition-colors hover:text-white">
              {pick("Quickstart", "Tích hợp API")}
            </a>
            <a href="#security" className="transition-colors hover:text-white">
              {pick("Access control", "Phân quyền")}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher variant="dark" />
            <button
              type="button"
              onClick={() => onOpenAuth("signin")}
              className="cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium text-slate-200 transition-colors hover:text-white"
            >
              {pick("Sign in", "Đăng nhập")}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="btn-primary-sheen hidden cursor-pointer items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold text-[#07150E] transition-transform duration-150 hover:-translate-y-0.5 sm:inline-flex"
            >
              {pick("Get started", "Bắt đầu")}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Centered Monumental Display Headline + Wide Interactive Workbench */}
      <section ref={heroRef} className="relative z-10 pb-20 pt-28 sm:pb-24 sm:pt-36">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-4xl text-center">
            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="text-[clamp(2.65rem,6vw,4.5rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-white"
            >
              {pick(
                "Architecture-grade code docs, verified against your AST.",
                "Tài liệu mã nguồn chuẩn kiến trúc, xác thực bằng AST."
              )}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: EASE_OUT }}
              className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
            >
              {pick(
                "Parse GitHub repositories with Tree-sitter, synthesize bottom-up Markdown and Mermaid diagrams, and deliver verified output over a multi-tenant API.",
                "Phân tích kho mã GitHub bằng Tree-sitter, sinh tài liệu Markdown và sơ đồ Mermaid theo thứ tự phụ thuộc, phân phối qua Cloud API đa khách hàng."
              )}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.14, ease: EASE_OUT }}
              className="mt-8 flex justify-center"
            >
              <button
                type="button"
                onClick={() => onOpenAuth("signin")}
                className="btn-primary-sheen group inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-bold text-[#07150E] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <KeyRound className="h-4 w-4" />
                {pick("Open Developer Console", "Mở Developer Console")}
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            </motion.div>
          </div>

          {/* Wide Interactive Pipeline Workbench */}
          <motion.div
            id="pipeline"
            style={{ y: showcaseY }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: EASE_OUT }}
            className="mx-auto mt-14 max-w-5xl scroll-mt-24"
          >
            <InteractivePipelineShowcase />
          </motion.div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="relative z-10 scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="max-w-2xl"
          >
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
              {pick(
                "Built for verifiable accuracy in production",
                "Thiết kế cho độ chính xác kỹ thuật ở môi trường production"
              )}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-300">
              {pick(
                "Every stage pairs deterministic static analysis with automated verification so downstream RAG chatbots and engineers receive dependable documentation.",
                "Mỗi chặng kết hợp phân tích tĩnh bằng mã nguồn với kiểm duyệt tự động để chatbot RAG và lập trình viên luôn nhận tài liệu đáng tin cậy."
              )}
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  onMouseMove={handleCardPointerMove}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min(idx * 0.04, 0.2),
                    ease: EASE_OUT,
                  }}
                  className={`interactive-card group rounded-2xl p-6 transition-colors duration-200 hover:border-[#3ECF8E]/35 ${feat.span}`}
                >
                  <div className="relative z-10 inline-flex rounded-xl border border-[#3ECF8E]/25 bg-[#3ECF8E]/10 p-2.5 text-[#3ECF8E]">
                    <Icon className="h-5 w-5" />
                  </div>

                  <h3 className="relative z-10 mt-5 text-base font-semibold tracking-tight text-white">
                    {feat.title}
                  </h3>
                  <p className="relative z-10 mt-2 text-sm leading-relaxed text-slate-300">
                    {feat.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive API Quickstart */}
      <section
        id="quickstart"
        className="relative z-10 scroll-mt-20 border-y border-white/[0.09] bg-[#131722]/90 py-20 backdrop-blur-sm"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="space-y-6 lg:col-span-5"
            >
              <div>
                <h2 className="text-3xl font-bold tracking-[-0.025em] text-white">
                  {pick("Integrate over standard HTTP REST", "Tích hợp nhanh qua HTTP REST chuẩn")}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-slate-300">
                  {pick(
                    "Send one request with your X-API-Key header and receive structured documentation ready for RAG ingestion or browser preview.",
                    "Gửi một yêu cầu kèm header X-API-Key và nhận tài liệu có cấu trúc sẵn sàng nạp vào RAG hoặc đọc trực tiếp trên trình duyệt."
                  )}
                </p>
              </div>

              <ol className="space-y-4">
                {quickstartSteps.map((step) => (
                  <li key={step.n} className="flex items-start gap-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#3ECF8E]/35 bg-[#3ECF8E]/12 font-mono text-xs font-bold text-[#3ECF8E] tabular-nums">
                      {step.n}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-white">{step.title}</div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-300">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </motion.div>

            {/* Interactive Code Window */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.42, delay: 0.06, ease: EASE_OUT }}
              className="overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0D1018] shadow-2xl lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.09] bg-[#181D29] px-4">
                <div className="flex items-center gap-1" role="tablist">
                  {(
                    [
                      { id: "curl", label: "cURL" },
                      { id: "ts", label: "TypeScript" },
                      { id: "response", label: "Progress JSON" },
                    ] as Array<{ id: SnippetTab; label: string }>
                  ).map((t) => {
                    const active = snippetTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSnippetTab(t.id)}
                        className={`relative cursor-pointer px-3.5 py-3 font-mono text-xs font-medium transition-colors ${
                          active ? "text-white" : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {t.label}
                        {active && (
                          <motion.div
                            layoutId="quickstart-tab-line"
                            transition={{ duration: 0.2, ease: EASE_OUT }}
                            className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#3ECF8E]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.06] px-3 py-1 font-mono text-xs font-medium text-white transition-colors hover:border-[#3ECF8E]/50 hover:bg-white/[0.12]"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#3ECF8E]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? pick("Copied", "Đã chép") : "Copy"}
                </button>
              </div>

              <div className="p-5">
                <AnimatePresence mode="wait">
                  <motion.pre
                    key={snippetTab}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="overflow-x-auto font-mono text-xs leading-6 text-slate-100"
                  >
                    {snippets[snippetTab]}
                  </motion.pre>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Least-Privilege RBAC & Tenant Isolation (Flat Editorial Layout, No Nested Card Cages) */}
      <section id="security" className="relative z-10 scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="text-3xl font-bold tracking-[-0.025em] text-white">
                {pick(
                  "Least-privilege access from sign-in to every job query",
                  "Phân quyền chặt chẽ từ đăng nhập tới từng truy vấn Job"
                )}
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                {pick(
                  "Accounts authenticate with Supabase Auth JWT and default to Viewer until promoted by an admin, protecting LLM quotas from unauthorized key creation.",
                  "Tài khoản xác thực bằng Supabase Auth JWT và mặc định ở vai trò Viewer cho tới khi được Admin duyệt nâng quyền, bảo vệ quota LLM khỏi truy cập trái phép."
                )}
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup")}
                  className="btn-primary-sheen inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-[#07150E] transition-transform duration-150 hover:-translate-y-0.5"
                >
                  {pick("Create portal account", "Tạo tài khoản Portal")}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-white/[0.1] border-y border-white/[0.1] lg:col-span-7">
              {roles.map((r) => (
                <div
                  key={r.name}
                  className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                >
                  <div className="font-mono text-sm font-semibold text-[#3ECF8E] sm:col-span-3">
                    {r.name}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300 sm:col-span-9">{r.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.09] bg-[#0D1017]/90 py-7 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <GitBranch className="h-3.5 w-3.5 text-[#3ECF8E]" />
            <span className="font-semibold text-white">CodeDoc</span>
            <span>
              {pick(
                "Code Documentation Generator (Team 2.1)",
                "Code Documentation Generator (Nhóm 2.1)"
              )}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onOpenAuth("signin")}
              className="cursor-pointer font-semibold text-white transition-colors hover:text-[#3ECF8E]"
            >
              {pick("Console Sign In", "Đăng nhập Console")}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
