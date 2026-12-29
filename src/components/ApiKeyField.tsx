import { Eye, EyeOff, X } from "lucide-react";
import { useRef } from "react";
import { Field } from "@/components/portal-kit";
import { useLanguage } from "@/lib/i18n";

/** Enough of a key to recognise it, without showing the secret part. */
export function maskApiKey(key: string): string {
  return key.length <= 20 ? "•".repeat(12) : `${key.slice(0, 11)}${"•".repeat(12)}${key.slice(-4)}`;
}

const ICON_BUTTON =
  "flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-soft hover:bg-sunken hover:text-ink";

/** An optional API key: hidden until revealed, and cleared with one click. */
export function ApiKeyField({
  value,
  onChange,
  revealed,
  onRevealedChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  revealed: boolean;
  onRevealedChange: (next: boolean) => void;
  placeholder: string;
}) {
  const { pick } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const revealLabel = revealed ? pick("Hide key", "Ẩn key") : pick("Show key", "Hiện key");
  const clearLabel = pick("Clear key", "Xóa key");
  const RevealIcon = revealed ? EyeOff : Eye;

  return (
    <Field label="API Key">
      {({ id }) => (
        <div className="relative">
          <input
            ref={inputRef}
            id={id}
            type={revealed ? "text" : "password"}
            // Browsers ignore "off" here and would fill in the login password.
            autoComplete="new-password"
            autoCapitalize="off"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="field font-mono"
            // .field sets its own padding, so utilities cannot be relied on to win.
            style={value ? { paddingRight: "5rem" } : undefined}
          />
          {value && (
            <div className="absolute inset-y-0 right-1 flex items-center">
              <button
                type="button"
                aria-label={revealLabel}
                title={revealLabel}
                onClick={() => onRevealedChange(!revealed)}
                className={ICON_BUTTON}
              >
                <RevealIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={clearLabel}
                title={clearLabel}
                onClick={() => {
                  onChange("");
                  onRevealedChange(false);
                  inputRef.current?.focus();
                }}
                className={ICON_BUTTON}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
