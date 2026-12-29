import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { AsciiField } from "@/components/AsciiField";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MotionToggle } from "@/components/MotionToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Field, IconButton, Logo, Notice } from "@/components/portal-kit";
import { useLanguage } from "@/lib/i18n";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

interface AuthPageProps {
  initialMode?: "signin" | "signup";
  onModeChange?: (mode: "signin" | "signup") => void;
  onBackToLanding?: () => void;
}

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
          switchMode("signin");
          setNotice(
            pick(
              "Account created. Open the confirmation link in your email, then sign in.",
              "Đã tạo tài khoản. Hãy mở liên kết xác nhận trong email rồi đăng nhập."
            )
          );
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

  const isSignIn = mode === "signin";

  const roles = [
    {
      name: "Viewer",
      body: pick("View your own data.", "Xem dữ liệu của mình."),
    },
    {
      name: "Developer",
      body: pick(
        "Also create test keys and run jobs.",
        "Thêm quyền tạo key thử nghiệm và chạy job."
      ),
    },
    {
      name: "Admin",
      body: pick(
        "Also manage accounts, limits, and production keys.",
        "Thêm quyền quản lý tài khoản, hạn mức và key production."
      ),
    },
  ];

  return (
    <div className="blueprint relative isolate flex min-h-dvh flex-col">
      <AsciiField shape="wave" className="absolute inset-x-0 bottom-0 -z-10 h-72 text-accent opacity-60" />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1152px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <span className="flex items-center gap-3">
            <Logo />
            <span className="font-display text-lg font-semibold tracking-tight">CodeDoc</span>
          </span>
          <div className="flex items-center gap-1">
            <MotionToggle />
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[960px] flex-1 px-4 py-8 sm:px-6 sm:py-14">
        {onBackToLanding && (
          <Button variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3" onClick={onBackToLanding}>
            {pick("Back to home", "Về trang chủ")}
          </Button>
        )}

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="framed mt-4 grid border border-line bg-surface md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
        >
          <div className="p-6 sm:p-9">
            <h1 className="text-[32px] leading-tight font-medium tracking-tight">
              {isSignIn
                ? pick("Sign in to CodeDoc", "Đăng nhập CodeDoc")
                : pick("Create your account", "Tạo tài khoản")}
            </h1>
            <p className="mt-2 text-sm text-soft">
              {isSignIn ? pick("New here?", "Chưa có tài khoản?") : pick("Already registered?", "Đã có tài khoản?")}{" "}
              <button
                type="button"
                onClick={() => switchMode(isSignIn ? "signup" : "signin")}
                className="min-h-9 rounded font-medium text-accent hover:underline"
              >
                {isSignIn ? pick("Create an account", "Tạo tài khoản") : pick("Sign in", "Đăng nhập")}
              </button>
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {!isSupabaseConfigured && (
                <Notice tone="warn">
                  {pick(
                    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY (Publishable Key) in .env.",
                    "Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (Publishable Key) trong file .env."
                  )}
                </Notice>
              )}
              <AnimatePresence>{notice && <Notice tone="ok">{notice}</Notice>}</AnimatePresence>

              {!isSignIn && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                  <Field label={pick("Full name (optional)", "Họ và tên (không bắt buộc)")}>
                    {({ id }) => (
                      <input
                        id={id}
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="field"
                      />
                    )}
                  </Field>
                </motion.div>
              )}

              <Field label="Email">
                {({ id }) => (
                  <input
                    id={id}
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field"
                  />
                )}
              </Field>

              <Field
                label={pick("Password", "Mật khẩu")}
                hint={isSignIn ? undefined : pick("At least 6 characters.", "Ít nhất 6 ký tự.")}
              >
                {({ id, describedBy }) => (
                  <div className="relative">
                    <input
                      id={id}
                      aria-describedby={describedBy}
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={isSignIn ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="field pr-12"
                    />
                    <IconButton
                      label={
                        showPassword
                          ? pick("Hide password", "Ẩn mật khẩu")
                          : pick("Show password", "Hiện mật khẩu")
                      }
                      icon={showPassword ? EyeOff : Eye}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute top-0.5 right-0.5"
                    />
                  </div>
                )}
              </Field>

              <AnimatePresence>{error && <Notice tone="bad">{error}</Notice>}</AnimatePresence>

              <Button
                type="submit"
                variant="primary"
                busy={loading}
                disabled={!isSupabaseConfigured}
                className="w-full"
              >
                {isSignIn ? pick("Sign in", "Đăng nhập") : pick("Create account", "Tạo tài khoản")}
              </Button>
            </form>
          </div>

          <aside className="border-t border-line bg-sunken p-6 sm:p-9 md:border-t-0 md:border-l">
            <h2 className="text-lg font-semibold">
              {pick("What each role can do", "Mỗi vai trò làm được gì")}
            </h2>
            <dl className="mt-4">
              {roles.map((r) => (
                <div key={r.name} className="border-t border-line py-3">
                  <dt className="text-sm font-semibold">{r.name}</dt>
                  <dd className="mt-0.5 text-sm leading-relaxed text-soft">{r.body}</dd>
                </div>
              ))}
            </dl>
            <p className="border-t border-line pt-3 text-sm leading-relaxed text-soft">
              {pick(
                "New accounts start as Viewer. An admin can change your role.",
                "Tài khoản mới bắt đầu là Viewer. Admin có thể đổi vai trò cho bạn."
              )}
            </p>
          </aside>
        </motion.div>
      </main>
    </div>
  );
}
