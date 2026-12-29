import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button, Field, Segmented } from "@/components/portal-kit";
import { isLikelySourceCodeFile } from "@/lib/github";
import { useLanguage } from "@/lib/i18n";
import type { AnalyzeRequest, Granularity } from "@/lib/useAnalyzeRequest";
import type { GithubError } from "@/lib/useGithubData";

/** A list from GitHub, or a text box when there is no list or the value is not in it. */
function PickOrType({
  id,
  describedBy,
  value,
  options,
  emptyLabel,
  otherLabel,
  onChange,
  placeholder,
  error,
}: {
  id: string;
  describedBy?: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  /** Names the empty value; without it a value is required. */
  emptyLabel?: string;
  otherLabel: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** Why the typed value cannot be used. */
  error?: string;
}) {
  const { pick } = useLanguage();
  const [typing, setTyping] = useState(false);
  const listed = !value || options.some((o) => o.value === value);

  if (options.length > 0 && listed && !typing) {
    return (
      <select
        id={id}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => {
          if (e.target.value === "__other__") setTyping(true);
          else onChange(e.target.value);
        }}
        className="field font-mono"
      >
        {emptyLabel && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="__other__">{otherLabel}</option>
      </select>
    );
  }

  return (
    <>
      <input
        id={id}
        aria-describedby={error ? `${id}-error` : describedBy}
        aria-invalid={error ? true : undefined}
        type="text"
        required={!emptyLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="field font-mono"
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] leading-relaxed text-bad">
          {error}
        </p>
      )}
      {options.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setTyping(false);
            if (!listed) onChange(emptyLabel ? "" : options[0]!.value);
          }}
          className="mt-1 min-h-8 rounded text-[13px] font-medium text-accent underline underline-offset-2"
        >
          {pick("Choose from the list", "Chọn từ danh sách")}
        </button>
      )}
    </>
  );
}

const STATUS_MARKS: Record<string, { mark: string; className: string }> = {
  added: { mark: "A", className: "text-ok" },
  removed: { mark: "D", className: "text-bad" },
  renamed: { mark: "R", className: "text-accent" },
};

export function AnalyzeRequestFields({ request }: { request: AnalyzeRequest }) {
  const { pick, dateLocale } = useLanguage();
  const [filesView, setFilesView] = useState<"pick" | "type">("pick");
  const { repo, commits, files, changedFiles } = request;

  function describeGithubError(error: GithubError, notFound: string): string {
    if (error === "GITHUB_NOT_FOUND") return notFound;
    if (error === "GITHUB_RATE_LIMIT") {
      return pick(
        "GitHub's hourly request limit is used up. Type the values yourself.",
        "Đã hết lượt gọi GitHub trong giờ này. Bạn hãy tự nhập các ô."
      );
    }
    return pick(
      "Could not reach GitHub. Type the values yourself.",
      "Không kết nối được GitHub. Bạn hãy tự nhập các ô."
    );
  }

  const repoHint = repo.loading
    ? pick("Loading branches from GitHub...", "Đang tải danh sách nhánh từ GitHub...")
    : repo.error
      ? describeGithubError(
          repo.error,
          pick(
            "GitHub has no public repository at this address.",
            "GitHub không có repository công khai nào ở địa chỉ này."
          )
        )
      : undefined;

  const filesHint = files.loading
    ? pick("Loading the files in this commit...", "Đang tải các file trong commit này...")
    : files.error
      ? describeGithubError(
          files.error,
          pick("GitHub does not have this commit.", "GitHub không có commit này.")
        )
      : changedFiles.length > 0
        ? pick(
            `Only the code in these ${changedFiles.length} files will be analyzed.`,
            `Chỉ phân tích phần code trong ${changedFiles.length} file này.`
          )
        : pick(
            "No files listed, so the whole repository will be analyzed.",
            "Chưa có file nào nên sẽ phân tích toàn bộ repository."
          );

  const commitFiles = files.data ?? [];
  const known = new Set(commitFiles.map((f) => f.filename));
  const fileRows = [
    ...commitFiles,
    ...changedFiles.filter((f) => !known.has(f)).map((filename) => ({ filename, status: "" })),
  ];
  const setFiles = (paths: string[]) => request.setChangedFilesText(paths.join("\n"));

  return (
    <>
      <Field label={pick("Repository address", "Địa chỉ repository")} hint={repoHint}>
        {({ id, describedBy }) => (
          <div className="flex gap-2">
            <input
              id={id}
              aria-describedby={describedBy}
              type="url"
              required
              value={request.repoUrl}
              onChange={(e) => request.setRepoUrl(e.target.value)}
              className="field min-w-0 font-mono"
            />
            <Button
              aria-label={pick("Reload from GitHub", "Tải lại từ GitHub")}
              title={pick("Reload from GitHub", "Tải lại từ GitHub")}
              disabled={repo.loading}
              onClick={request.refresh}
            >
              <RefreshCw className={`h-4 w-4 ${repo.loading ? "animate-spin" : ""}`} aria-hidden="true" />
            </Button>
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={pick("Branch", "Nhánh")}>
          {({ id }) => (
            <PickOrType
              // A new repository starts from its own list again.
              key={request.repoUrl}
              id={id}
              value={request.branch}
              options={(repo.data?.branches ?? []).map((name) => ({ value: name, label: name }))}
              otherLabel={pick("Another branch...", "Nhánh khác...")}
              onChange={request.setBranch}
            />
          )}
        </Field>
        <Field label={pick("One document per", "Mỗi tài liệu cho một")}>
          {({ id }) => (
            <select
              id={id}
              value={request.granularity}
              onChange={(e) => request.setGranularity(e.target.value as Granularity)}
              className="field"
            >
              <option value="node">{pick("Function", "Hàm")}</option>
              <option value="module">{pick("Module", "Module")}</option>
            </select>
          )}
        </Field>
      </div>

      <Field label={pick("Commit", "Commit")}>
        {({ id }) => (
          <PickOrType
            key={`${request.repoUrl}@${request.branch}`}
            id={id}
            value={request.commitSha}
            options={(commits.data ?? []).map((c) => {
              const date = c.date ? `, ${new Date(c.date).toLocaleDateString(dateLocale)}` : "";
              return { value: c.sha, label: `${c.shortSha} ${c.message} (${c.author}${date})` };
            })}
            emptyLabel={pick("Latest on the branch", "Mới nhất trên nhánh")}
            otherLabel={pick("Another commit...", "Commit khác...")}
            placeholder={pick("Empty for the latest", "Để trống để lấy mới nhất")}
            error={
              request.commitShaInvalid
                ? pick(
                    "A commit SHA has 6 to 64 characters, only 0-9 and a-f. Branch names and HEAD do not work here; leave it empty for the latest commit.",
                    "Mã commit gồm 6 đến 64 ký tự, chỉ có 0-9 và a-f. Không dùng tên nhánh hay HEAD ở đây; để trống để lấy commit mới nhất."
                  )
                : undefined
            }
            onChange={request.setCommitSha}
          />
        )}
      </Field>

      <div
        className={`flex flex-col gap-3 ${
          commitFiles.length > 0 && filesView === "pick" ? "min-h-40" : ""
        }`}
      >
        {commitFiles.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              label={pick("How to choose files", "Cách chọn file")}
              value={filesView}
              onChange={setFilesView}
              options={[
                { id: "pick", label: pick("Choose files", "Chọn file") },
                { id: "type", label: pick("Type paths", "Nhập đường dẫn") },
              ]}
            />
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" onClick={() => setFiles(commitFiles.map((f) => f.filename))}>
                {pick("All", "Tất cả")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setFiles(commitFiles.map((f) => f.filename).filter(isLikelySourceCodeFile))
                }
              >
                {pick("Code only", "Chỉ file code")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setFiles([])}>
                {pick("None", "Bỏ chọn")}
              </Button>
            </div>
          </div>
        )}

        {commitFiles.length > 0 && filesView === "pick" ? (
          <div role="group" aria-label={pick("Changed files", "File đã đổi")} className="flex min-h-0 flex-col">
            <ul className="max-h-56 min-h-0 overflow-y-auto rounded-lg border border-line-strong py-1">
              {fileRows.map((file) => {
                const status = STATUS_MARKS[file.status] ?? { mark: "M", className: "text-warn" };
                return (
                  <li key={file.filename}>
                    <label className="flex min-h-9 cursor-pointer items-center gap-3 px-3 py-1.5 font-mono text-[13px] hover:bg-sunken">
                      <input
                        type="checkbox"
                        checked={changedFiles.includes(file.filename)}
                        onChange={(e) =>
                          setFiles(
                            e.target.checked
                              ? [...changedFiles, file.filename]
                              : changedFiles.filter((f) => f !== file.filename)
                          )
                        }
                        className="h-4 w-4 shrink-0 accent-accent"
                      />
                      <span className="min-w-0 flex-1 break-all">{file.filename}</span>
                      {file.status && (
                        <span title={file.status} className={`font-semibold ${status.className}`}>
                          {status.mark}
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
            <p role="status" className="mt-1.5 text-[13px] leading-relaxed text-faint">
              {filesHint}
            </p>
          </div>
        ) : (
          <Field
            label={pick("Changed files (optional)", "File đã đổi (không bắt buộc)")}
            hint={`${pick("One path per line.", "Mỗi dòng một đường dẫn.")} ${filesHint}`}
          >
            {({ id, describedBy }) => (
              <textarea
                id={id}
                aria-describedby={describedBy}
                rows={3}
                value={request.changedFilesText}
                onChange={(e) => request.setChangedFilesText(e.target.value)}
                placeholder="src/auth/login.ts"
                className="field font-mono"
              />
            )}
          </Field>
        )}
      </div>
    </>
  );
}
