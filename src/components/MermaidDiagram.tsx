import { AlertTriangle, Check, Code2, Copy, Eye } from "lucide-react";
import mermaid from "mermaid";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "../lib/i18n";
import { useTheme } from "../lib/theme";

let lastMermaidTheme: "light" | "dark" | null = null;

function ensureMermaidInit(mode: "light" | "dark") {
  if (lastMermaidTheme === mode) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    themeVariables:
      mode === "dark"
        ? {
            background: "#11151E",
            primaryColor: "#1B2436",
            primaryBorderColor: "#3ECF8E",
            primaryTextColor: "#F1F5F9",
            lineColor: "#64748B",
            secondaryColor: "#161B26",
            tertiaryColor: "#1E2534",
            mainBkg: "#1B2436",
            nodeBorder: "#3ECF8E",
            clusterBkg: "#141A26",
            clusterBorder: "#334155",
            titleColor: "#F8FAFC",
            edgeLabelBackground: "#11151E",
            actorBkg: "#1B2436",
            actorBorder: "#3ECF8E",
            actorTextColor: "#F1F5F9",
            signalColor: "#94A3B8",
            signalTextColor: "#E2E8F0",
            fontFamily: "Be Vietnam Pro, -apple-system, sans-serif",
            fontSize: "13px",
          }
        : {
            background: "#FFFFFF",
            primaryColor: "#eff6ff",
            primaryBorderColor: "#3b82f6",
            primaryTextColor: "#0f172a",
            lineColor: "#64748b",
            secondaryColor: "#f8fafc",
            tertiaryColor: "#f1f5f9",
            fontFamily: "Be Vietnam Pro, -apple-system, sans-serif",
            fontSize: "13px",
          },
    flowchart: { curve: "basis", padding: 12 },
  });
  lastMermaidTheme = mode;
}

interface MermaidDiagramProps {
  chart: string;
  title?: string;
}

export function MermaidDiagram({ chart, title }: MermaidDiagramProps) {
  const { pick } = useLanguage();
  const { theme } = useTheme();
  const displayTitle = title ?? pick("Mermaid diagram", "Sơ đồ Mermaid");
  const reactId = useId();
  const safeId = `mmd_${reactId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const cleanedChart = chart
    .trim()
    .replace(/^```(?:mermaid)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setSvg(null);

    if (!cleanedChart) return;
    ensureMermaidInit(theme);

    const renderId = `${safeId}_${theme}_${Date.now()}`;
    mermaid
      .render(renderId, cleanedChart)
      .then((res) => {
        if (!cancelled) {
          setSvg(res.svg);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to render Mermaid diagram.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cleanedChart, safeId, theme]);

  function handleCopy() {
    void navigator.clipboard.writeText(cleanedChart);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-white/[0.1] dark:bg-[#11151E]">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2 dark:border-white/[0.08] dark:bg-[#161B26]">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {displayTitle}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/[0.12] dark:bg-[#11151E] dark:text-slate-300 dark:hover:bg-white/[0.08]"
          >
            {showCode ? <Eye className="h-3 w-3" /> : <Code2 className="h-3 w-3" />}
            {showCode ? pick("Diagram", "Xem sơ đồ") : pick("Source", "Xem mã")}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/[0.12] dark:bg-[#11151E] dark:text-slate-300 dark:hover:bg-white/[0.08]"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600 dark:text-[#3ECF8E]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copied ? pick("Copied", "Đã chép") : "Copy"}
          </button>
        </div>
      </div>

      {showCode ? (
        <pre className="overflow-x-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-sky-200">
          {cleanedChart}
        </pre>
      ) : error ? (
        <div className="space-y-2 p-4">
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {pick(
                "Unable to render SVG for this diagram. Showing raw Mermaid source below.",
                "Không thể dựng SVG cho sơ đồ này. Hiển thị mã nguồn Mermaid bên dưới."
              )}
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-sky-200">
            {cleanedChart}
          </pre>
        </div>
      ) : svg ? (
        <div
          className="mermaid-svg-host overflow-x-auto bg-white p-5 dark:bg-[#11151E]"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="flex h-28 items-center justify-center text-xs text-slate-400 dark:text-slate-500">
          {pick("Rendering Mermaid diagram...", "Đang dựng sơ đồ Mermaid...")}
        </div>
      )}
    </div>
  );
}
