import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Terminal,
  User,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { InteractiveConstellationBg } from "../components/InteractiveConstellationBg";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { API_BASE_URL } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

interface AuthPageProps {
  initialMode?: "signin" | "signup";
  onModeChange?: (mode: "signin" | "signup") => void;
  onBackToLanding?: () => void;
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function AuthPage({
  initialMode = "signin",
  onModeChange,
  onBackToLanding,
}: AuthPageProps) {
  const { pick } = useLanguage();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function switchMode(next: "signin" | "signup") {
    setMode(next);
    setError(null);
    setNotice(null);
    onModeChange?.(next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === "signin") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() || email.trim().split("@")[0] },
          },
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setNotice(
            pick(
              "Account created. Check your inbox to confirm your email (or disable Confirm Email in Supabase Auth for local development), then sign in.",
              "Đăng ký thành công. Vui lòng kiểm tra email để xác nhận (hoặc tắt Confirm Email trong Supabase Auth cho môi trường dev) rồi đăng nhập."
            )
          );
          switchMode("signin");
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick("Authentication failed.", "Không thể xác thực tài khoản.")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#0F1117] px-4 py-8 text-slate-100 sm:px-6 lg:py-12">
      <div className="pointer-events-none fixed inset-0" aria-hidden="true">
        <div className="bg-hero-glow absolute inset-0" />
        <div className="bg-studio-grid absolute inset-0 [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,#000_55%,transparent_100%)]" />
      </div>
      <InteractiveConstellationBg />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="relative z-10 mx-auto w-full max-w-5xl"
      >
        {/* Top Utility Bar */}
        <div className="mb-5 flex items-center justify-between gap-3">
          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="group inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/[0.1] bg-[#161A23]/85 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur-sm transition-colors hover:border-white/[0.22] hover:bg-[#1D2331] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
              {pick("Back to home", "Quay lại trang chủ")}
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3">
            <span className="hidden max-w-64 truncate font-mono text-xs text-slate-400 sm:inline">
              {API_BASE_URL}
            </span>
            <LanguageSwitcher variant="dark" />
          </div>
        </div>

        {/* Split Container */}
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-white/[0.12] bg-[#161A23]/92 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md lg:grid-cols-12">
          {/* Left Context Column */}
          <div className="relative flex flex-col justify-between border-b border-white/[0.08] bg-gradient-to-br from-[#191F2C] via-[#141925] to-[#111722] p-7 sm:p-9 lg:col-span-6 lg:border-b-0 lg:border-r">
            <div>
              <div className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.15] bg-[#10141D]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M9 7L4 12L9 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M15 7L20 12L15 17" stroke="#3ECF8E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span>CodeDoc</span>
              </div>

              <h2 className="mt-7 text-2xl font-bold leading-tight tracking-[-0.025em] text-white sm:text-[28px]">
                {pick(
                  "API governance console for engineering teams.",
                  "Trung tâm quản trị API cho đội ngũ kỹ thuật."
                )}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {pick(
                  "Issue scoped X-API-Key credentials, enforce per-client quotas, and inspect verified Markdown and Mermaid documentation directly in your browser.",
                  "Cấp phát khóa X-API-Key theo phân quyền, kiểm soát hạn mức từng dịch vụ và đọc trực tiếp tài liệu Markdown cùng sơ đồ Mermaid."
                )}
              </p>

              {/* Compact Gateway Spec Preview */}
              <div className="mt-7 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0E121B]/95">
                <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#141925] px-3.5 py-2 font-mono text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-[#3ECF8E]" />
                    api-gateway.session
                  </span>
                  <span className="text-[#3ECF8E]">SHA-256 / JWT</span>
                </div>
                <div className="space-y-2 p-4 font-mono text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-500">key_prefix</span>
                    <span className="text-white">docai_live_••••••••</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-500">verifier_gate</span>
                    <span className="text-[#3ECF8E]">0% hallucination</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-500">isolation</span>
                    <span className="text-sky-300">Multi-tenant RBAC</span>
                  </div>
                </div>
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                {[
                  pick(
                    "Show-once secret reveal with instant rotate and revoke",
                    "Hiển thị raw key một lần duy nhất, xoay và thu hồi tức thì"
                  ),
                  pick(
                    "Live job tracking with searchable Markdown and SVG diagrams",
                    "Theo dõi tiến độ realtime và đọc tài liệu Markdown kèm sơ đồ SVG"
                  ),
                  pick(
                    "Full backward compatibility with static ENV keys for Team 2.2",
                    "Tương thích hoàn toàn với khóa tĩnh ENV của hệ thống RAG Nhóm 2.2"
                  ),
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3ECF8E]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 flex items-start gap-2.5 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-slate-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3ECF8E]" />
              <span>
                {pick(
                  "New accounts start as Viewer until promoted by an Admin. Emails listed in PORTAL_ADMIN_EMAILS or the first registered user automatically become Admin.",
                  "Tài khoản mới mặc định nhận quyền Viewer chờ Admin nâng lên Developer. Email trong PORTAL_ADMIN_EMAILS hoặc người dùng đầu tiên sẽ tự động nhận quyền Admin."
                )}
              </span>
            </div>
          </div>

          {/* Right Form Column */}
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
            <div className="mx-auto w-full max-w-md">
              {/* Sliding Segmented Tabs */}
              <div className="mb-7 grid grid-cols-2 rounded-xl border border-white/[0.1] bg-[#0F131C] p-1 text-xs font-semibold">
                {(
                  [
                    { id: "signin", label: pick("Sign in", "Đăng nhập") },
                    { id: "signup", label: pick("Create account", "Tạo tài khoản") },
                  ] as const
                ).map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => switchMode(tab.id)}
                      className={`relative cursor-pointer rounded-lg py-2.5 transition-colors ${
                        active ? "text-white" : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {active && (
                        <motion.div
                          layoutId="auth-mode-pill"
                          transition={{ duration: 0.22, ease: EASE_OUT }}
                          className="absolute inset-0 rounded-lg border border-white/[0.1] bg-[#1E2534] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="mb-6"
                >
                  <h1 className="text-2xl font-bold tracking-tight text-white">
                    {mode === "signin"
                      ? pick("Welcome back", "Chào mừng trở lại")
                      : pick("Create your portal account", "Khởi tạo tài khoản Portal")}
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-400">
                    {mode === "signin"
                      ? pick(
                          "Sign in with Supabase Auth to access the Developer Console.",
                          "Đăng nhập bằng Supabase Auth để vào Developer Console."
                        )
                      : pick(
                          "Enter your details below to start using CodeDoc.",
                          "Điền thông tin bên dưới để bắt đầu sử dụng CodeDoc."
                        )}
                  </p>
                </motion.div>
              </AnimatePresence>

              {!isSupabaseConfigured && (
                <div className="mb-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <p className="leading-relaxed">
                      {pick(
                        "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY (Publishable Key) in .env.",
                        "Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (Publishable Key) trong file .env."
                      )}
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <AnimatePresence initial={false}>
                  {mode === "signup" && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="pb-1">
                        <label
                          htmlFor="auth-fullname"
                          className="mb-1.5 block text-xs font-semibold text-slate-200"
                        >
                          {pick("Full name", "Họ và tên")}
                        </label>
                        <div className="group relative">
                          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-[#3ECF8E]" />
                          <input
                            id="auth-fullname"
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={pick("Alex Nguyen", "Nguyễn Văn A")}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0F131C] py-3 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-[#3ECF8E]/70 focus:bg-[#111622] focus:outline-none focus:ring-2 focus:ring-[#3ECF8E]/20"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-semibold text-slate-200"
                  >
                    {pick("Email address", "Địa chỉ Email")}
                  </label>
                  <div className="group relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-[#3ECF8E]" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="developer@company.com"
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0F131C] py-3 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-[#3ECF8E]/70 focus:bg-[#111622] focus:outline-none focus:ring-2 focus:ring-[#3ECF8E]/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-slate-200"
                    >
                      {pick("Password", "Mật khẩu")}
                    </label>
                    {mode === "signup" && (
                      <span className="font-mono text-xs text-slate-500">
                        {pick("Min 6 characters", "Tối thiểu 6 ký tự")}
                      </span>
                    )}
                  </div>
                  <div className="group relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-[#3ECF8E]" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={pick("Enter your password", "Nhập mật khẩu của bạn")}
                      className="w-full rounded-xl border border-white/[0.12] bg-[#0F131C] py-3 pl-10 pr-11 text-sm text-white placeholder-slate-500 transition-colors focus:border-[#3ECF8E]/70 focus:bg-[#111622] focus:outline-none focus:ring-2 focus:ring-[#3ECF8E]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? pick("Hide password", "Ẩn mật khẩu")
                          : pick("Show password", "Hiện mật khẩu")
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                    >
                      {error}
                    </motion.div>
                  )}

                  {notice && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200"
                    >
                      {notice}
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loading || !isSupabaseConfigured}
                  className="btn-primary-sheen group mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-[#07150E] transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>
                    {mode === "signin"
                      ? pick("Sign in to Console", "Đăng nhập vào Console")
                      : pick("Create account", "Tạo tài khoản ngay")}
                  </span>
                  {!loading && (
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-white/[0.08] pt-5 text-center text-xs text-slate-400">
                {mode === "signin" ? (
                  <>
                    {pick("Need a portal account? ", "Chưa có tài khoản Developer Portal? ")}
                    <button
                      type="button"
                      onClick={() => switchMode("signup")}
                      className="cursor-pointer font-semibold text-[#3ECF8E] hover:underline"
                    >
                      {pick("Sign up", "Đăng ký ngay")}
                    </button>
                  </>
                ) : (
                  <>
                    {pick("Already have an account? ", "Đã có tài khoản? ")}
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="cursor-pointer font-semibold text-[#3ECF8E] hover:underline"
                    >
                      {pick("Sign in", "Đăng nhập")}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
