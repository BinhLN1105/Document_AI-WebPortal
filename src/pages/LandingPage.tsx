import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { AsciiField } from "@/components/AsciiField";
import { BottomUpDemo } from "@/components/BottomUpDemo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MotionToggle } from "@/components/MotionToggle";
import { PixelIcon, type PixelIconName } from "@/components/PixelIcon";
import { SourceToDoc } from "@/components/SourceToDoc";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, CodeBlock, Logo } from "@/components/portal-kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_BASE_URL } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import { Decode, Reveal, useMotion, useTypewriter } from "@/lib/motion";

interface LandingPageProps {
  onOpenAuth: (mode: "signin" | "signup") => void;
}

/** Read by the Playground to prefill its repository field after sign-up. */
const PENDING_REPO_KEY = "codedoc_pending_repo";

const EXAMPLE_REPOS = [
  "https://github.com/org/awesome-service",
  "https://github.com/org/billing-api",
  "https://github.com/org/mobile-app",
];

type SnippetTab = "curl" | "ts" | "response";

const SNIPPETS: Record<SnippetTab, string> = {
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
    commit_sha: null,
    changed_files: [],
    granularity: "node",
  }),
});

const { job_id } = await res.json();
// Then poll GET /api/v1/docs/jobs/\${job_id}`,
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

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { pick } = useLanguage();
  const [snippetTab, setSnippetTab] = useState<SnippetTab>("curl");
  const [repoUrl, setRepoUrl] = useState("");
  const [repoFocused, setRepoFocused] = useState(false);
  const typing = useMotion() && !repoFocused && repoUrl === "";
  const typed = useTypewriter(EXAMPLE_REPOS, typing);

  function handleRepoSubmit(e: FormEvent) {
    e.preventDefault();
    const url = repoUrl.trim();
    try {
      if (url) sessionStorage.setItem(PENDING_REPO_KEY, url);
      else sessionStorage.removeItem(PENDING_REPO_KEY);
    } catch {
      // Storage can be blocked; sign-up still works without the prefill.
    }
    onOpenAuth("signup");
  }

  const sections = [
    { id: "how", label: pick("How it works", "Cách hoạt động") },
    { id: "api", label: "API" },
    { id: "roles", label: pick("Roles", "Vai trò") },
  ];

  // The browser looks for #section before React has rendered it, so do it again on mount.
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  const steps: Array<{ icon: PixelIconName; sweep: "down" | "up" | "across"; title: string; body: string }> = [
    {
      icon: "read",
      sweep: "down",
      title: pick("Read the code", "Đọc code"),
      body: pick(
        "CodeDoc parses the repository to list its functions and which ones call each other.",
        "CodeDoc phân tích repository để liệt kê các hàm và hàm nào gọi hàm nào."
      ),
    },
    {
      icon: "stack",
      sweep: "up",
      title: pick("Write from the bottom up", "Viết từ dưới lên"),
      body: pick(
        "The AI documents the smallest functions first, then uses them to explain the functions that call them.",
        "AI viết tài liệu cho các hàm nhỏ trước, rồi dựa vào đó giải thích những hàm gọi chúng."
      ),
    },
    {
      icon: "check",
      sweep: "across",
      title: pick("Check against the code", "Đối chiếu với code"),
      body: pick(
        "Names the AI cites are looked up in the code, and diagrams are checked for errors. If something is wrong, the AI is asked to rewrite.",
        "Tên mà AI nhắc tới được tra lại trong code, sơ đồ được kiểm tra lỗi. Nếu có chỗ sai, AI phải viết lại."
      ),
    },
  ];

  const capabilities: Array<{ icon: PixelIconName; title: string; body: string }> = [
    {
      icon: "languages",
      title: pick("Five languages", "Năm ngôn ngữ"),
      body: pick(
        "TypeScript, JavaScript, Python, Java, and C#.",
        "TypeScript, JavaScript, Python, Java và C#."
      ),
    },
    {
      icon: "diagram",
      title: pick("Text and diagrams", "Văn bản và sơ đồ"),
      body: pick(
        "Read Markdown and Mermaid diagrams in the browser, or download them.",
        "Đọc Markdown và sơ đồ Mermaid trên trình duyệt, hoặc tải về."
      ),
    },
    {
      icon: "changed",
      title: pick("Only what changed", "Chỉ phần thay đổi"),
      body: pick(
        "Send the list of changed files to update part of the documentation.",
        "Gửi danh sách file đã đổi để cập nhật một phần tài liệu."
      ),
    },
    {
      icon: "progress",
      title: pick("Live progress", "Tiến độ trực tiếp"),
      body: pick(
        "Follow each job's current step and log while it runs.",
        "Theo dõi bước hiện tại và log của từng job khi đang chạy."
      ),
    },
    {
      icon: "key",
      title: pick("A key for each app", "Mỗi ứng dụng một key"),
      body: pick(
        "Set limits per key, and pause or revoke one at any time.",
        "Đặt hạn mức theo từng key, tạm dừng hoặc thu hồi bất cứ lúc nào."
      ),
    },
    {
      icon: "graph",
      title: pick("Call graph", "Đồ thị gọi hàm"),
      body: pick(
        "Move from a function to the ones it calls and the ones that call it.",
        "Đi từ một hàm tới những hàm nó gọi và những hàm gọi nó."
      ),
    },
  ];

  const roles = [
    {
      name: "Viewer",
      body: pick(
        "Every new account starts here. Can view its own data but cannot create keys.",
        "Mọi tài khoản mới bắt đầu ở đây. Xem được dữ liệu của mình, chưa tạo được key."
      ),
    },
    {
      name: "Developer",
      body: pick(
        "Creates sandbox and read-only keys, runs jobs, and reads the results.",
        "Tạo key Sandbox và key chỉ đọc, chạy job và đọc kết quả."
      ),
    },
    {
      name: "Admin",
      body: pick(
        "Creates production keys, sets limits, manages accounts, and reads the audit log.",
        "Tạo key cho production, đặt hạn mức, quản lý tài khoản và xem nhật ký."
      ),
    },
  ];

  const tabs: Array<{ id: SnippetTab; label: string; hint: string }> = [
    { id: "curl", label: "cURL", hint: pick("From a terminal or CI", "Từ terminal hoặc CI") },
    { id: "ts", label: "TypeScript", hint: pick("From your own service", "Từ ứng dụng của bạn") },
    {
      id: "response",
      label: pick("Progress response", "Phản hồi tiến độ"),
      hint: pick("What you get back while it runs", "Dữ liệu trả về khi job đang chạy"),
    },
  ];

  const heading =
    "text-[32px] leading-[1.15] font-medium tracking-tight text-balance sm:text-[44px]";
  const frame = "mx-auto max-w-[1152px] border-line md:border-x";
  const intro = "px-4 py-16 text-center sm:px-8 sm:py-20";
  const lead = "mx-auto mt-4 max-w-xl text-base leading-relaxed text-soft text-balance";

  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-20 border-b border-line bg-ground">
        <div className={`${frame} flex h-16 items-center justify-between gap-2 px-4 sm:px-6`}>
          <div className="flex items-center gap-8">
            <span className="flex items-center gap-3">
              <Logo />
              <span className="font-display text-lg font-semibold tracking-tight">CodeDoc</span>
            </span>
            <nav aria-label={pick("On this page", "Trong trang này")} className="hidden gap-1 lg:flex">
              {sections.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-soft transition-colors duration-150 hover:text-ink"
                >
                  {s.label}
                </a>
              ))}
            </nav>
          </div>
          <div className="flex items-center">
            <LanguageSwitcher />
            <ThemeToggle />
            <Button className="ml-2" onClick={() => onOpenAuth("signin")}>
              {pick("Sign in", "Đăng nhập")}
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="blueprint relative isolate overflow-hidden">
          <AsciiField
            shape="wave"
            className="absolute inset-x-0 bottom-0 -z-10 h-56 text-accent sm:h-72"
          />
          <div className={`mx-auto max-w-[1152px] relative px-4 pt-16 pb-60 text-center sm:px-8 sm:pt-24 sm:pb-72`}>
            <h1 className="text-[40px] leading-[1.08] font-medium tracking-[-0.03em] text-balance sm:text-[64px]">
              {pick("Documentation that points back to", "Tài liệu luôn dẫn về")}{" "}
              <span className="text-accent sm:block">
                <Decode text={pick("your code", "đúng dòng code")} />
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-soft text-pretty">
              {pick(
                "Give CodeDoc a GitHub repository. It writes the documentation, then checks the names it uses against your source.",
                "Đưa CodeDoc một repository GitHub. CodeDoc viết tài liệu, rồi đối chiếu những tên đã dùng với mã nguồn của bạn."
              )}
            </p>

            <form
              onSubmit={handleRepoSubmit}
              className="mx-auto mt-10 max-w-[600px] rounded-2xl border border-line bg-surface p-2 text-left shadow-[0_24px_60px_-24px_rgb(0_0_0/0.35)] transition-colors duration-150 focus-within:border-accent"
            >
              <label htmlFor="landing-repo" className="block px-3 pt-2 text-[13px] font-medium text-soft">
                {pick("GitHub repository", "Repository GitHub")}
              </label>
              <div className="relative">
                <input
                  id="landing-repo"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  aria-describedby="landing-repo-note"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  onFocus={() => setRepoFocused(true)}
                  onBlur={() => setRepoFocused(false)}
                  className="h-12 w-full bg-transparent px-3 font-mono text-base text-ink outline-none sm:text-[15px]"
                />
                {repoUrl === "" && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center overflow-hidden px-3 font-mono text-[15px] whitespace-nowrap text-faint"
                  >
                    {typing ? typed : EXAMPLE_REPOS[0]}
                    {typing && <span className="caret ml-0.5 h-5 w-2 shrink-0 bg-accent" />}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-col gap-3 border-t border-line px-1 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <p id="landing-repo-note" className="px-2 text-[13px] leading-5 text-soft">
                  {pick(
                    "You need an account to run it. The link is kept for the Playground.",
                    "Cần có tài khoản để chạy. Đường dẫn được giữ lại cho Playground."
                  )}
                </p>
                <Button type="submit" variant="primary" className="shrink-0">
                  {pick("Create an account", "Tạo tài khoản")}
                </Button>
              </div>
            </form>
            <div className="absolute right-3 bottom-3 rounded-lg border border-line bg-surface">
              <MotionToggle />
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className={`${frame} rail px-4 py-12 sm:px-8 sm:py-16`}>
            <Reveal>
              <SourceToDoc />
            </Reveal>
          </div>
        </section>

        <section id="how" tabIndex={-1} className="scroll-mt-16 border-t border-line outline-none">
          <div className={`${frame} rail`}>
            <Reveal className={intro}>
              <h2 className={heading}>{pick("How it works", "Cách hoạt động")}</h2>
            </Reveal>
            <ol className="grid border-t border-line md:grid-cols-3">
              {steps.map((step, i) => (
                <li
                  key={step.title}
                  className="border-line p-6 not-first:border-t sm:p-8 md:not-first:border-t-0 md:not-first:border-l"
                >
                  <Reveal delay={i * 80}>
                    <PixelIcon name={step.icon} sweep={step.sweep} />
                    <h3 className="mt-8 text-xl font-medium tracking-tight">
                      <span className="mr-2 text-accent tabular-nums">{i + 1}.</span>
                      {step.title}
                    </h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-soft">{step.body}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
            <div className="border-t border-line bg-surface">
              <BottomUpDemo />
            </div>
          </div>
        </section>

        <section id="api" tabIndex={-1} className="scroll-mt-16 border-t border-line outline-none">
          <div className={`${frame} rail`}>
            <Reveal className={intro}>
              <h2 className={heading}>
                {pick("Start a job with", "Tạo job bằng")}{" "}
                <span className="text-accent">{pick("one request", "một request")}</span>
              </h2>
              <p className={lead}>
                {pick(
                  "You get a job ID right away. Use it to follow progress and fetch the finished documentation.",
                  "Bạn nhận ngay mã job. Dùng mã đó để theo dõi tiến độ và lấy tài liệu khi hoàn tất."
                )}
              </p>
            </Reveal>
            <Tabs
              orientation="vertical"
              value={snippetTab}
              onValueChange={(next) => setSnippetTab(next as SnippetTab)}
              className="grid border-t border-line lg:grid-cols-[320px_minmax(0,1fr)]"
            >
              <TabsList
                aria-label={pick("Example shown", "Ví dụ hiển thị")}
                className="border-line max-lg:border-b lg:border-r"
              >
                {tabs.map((tab) => {
                  const on = snippetTab === tab.id;
                  return (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className={`relative block w-full cursor-pointer border-b border-line px-6 py-5 text-left max-lg:last:border-b-0 ${
                        on ? "bg-surface" : "hover:bg-surface"
                      }`}
                    >
                      {on && (
                        <motion.span
                          layoutId="snippet-tab"
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-[3px] bg-accent"
                        />
                      )}
                      <span className={`block font-medium ${on ? "text-ink" : "text-soft"}`}>{tab.label}</span>
                      <span className="mt-0.5 block text-sm text-faint">{tab.hint}</span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              <div className="min-w-0 p-4 sm:p-8 lg:min-h-[440px]">
                {tabs.map((tab) => (
                  <TabsContent key={tab.id} value={tab.id}>
                    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                      <CodeBlock title={tab.label} code={SNIPPETS[tab.id]} />
                    </motion.div>
                  </TabsContent>
                ))}
              </div>
            </Tabs>
          </div>
        </section>

        <section className="border-t border-line">
          <div className={`${frame} rail`}>
            <Reveal className={intro}>
              <h2 className={heading}>{pick("What you can do", "Bạn làm được gì")}</h2>
            </Reveal>
            {/* The 1px gap over the line colour draws the hairlines between cells. */}
            <dl className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {capabilities.map((c) => (
                <div
                  key={c.title}
                  className="bg-ground p-6 transition-colors duration-200 hover:bg-surface sm:p-8"
                >
                  <dt className="text-lg font-medium tracking-tight">
                    <span className="mb-8 block">
                      <PixelIcon name={c.icon} sweep="across" />
                    </span>
                    {c.title}
                  </dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-soft">{c.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="roles" tabIndex={-1} className="scroll-mt-16 border-t border-line outline-none">
          <div className={`${frame} rail`}>
            <Reveal className={intro}>
              <h2 className={heading}>
                {pick("You decide who can run jobs", "Bạn quyết định ai được chạy job")}
              </h2>
            </Reveal>
            <dl className="grid border-t border-line md:grid-cols-3">
              {roles.map((r) => (
                <div
                  key={r.name}
                  className="border-line p-6 not-first:border-t sm:p-8 md:not-first:border-t-0 md:not-first:border-l"
                >
                  <dt className="text-xl font-medium tracking-tight">{r.name}</dt>
                  <dd className="mt-2 text-[15px] leading-relaxed text-soft">{r.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="relative isolate overflow-hidden bg-accent text-on-accent">
          {/* Masked in the middle so the symbols never run behind the text. */}
          <AsciiField
            shape="sides"
            className="absolute inset-0 -z-10 opacity-70 max-lg:hidden [mask-image:linear-gradient(to_right,#000_18%,transparent_30%,transparent_70%,#000_82%)]"
          />
          <div className="mx-auto max-w-[640px] px-4 py-20 text-center sm:py-28">
            <h2 className={heading}>
              {pick("Try it on your repository", "Thử với repository của bạn")}
            </h2>
            <button
              type="button"
              onClick={() => onOpenAuth("signup")}
              className="mt-8 inline-flex min-h-12 cursor-pointer items-center rounded-lg bg-[#0a0a0a] px-6 text-[15px] font-medium text-white transition-transform duration-150 hover:scale-[1.02] focus-visible:outline-current active:scale-[0.97]"
            >
              {pick("Create an account", "Tạo tài khoản")}
            </button>
          </div>
        </section>
      </main>

      <footer className="border-line">
        <div className={`${frame} flex flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6`}>
          <p className="text-soft">
            <span className="font-semibold text-ink">CodeDoc</span>{" "}
            {pick("by Team 2.1", "của Nhóm 2.1")}
          </p>
          <Button variant="ghost" size="sm" onClick={() => onOpenAuth("signin")}>
            {pick("Sign in", "Đăng nhập")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
