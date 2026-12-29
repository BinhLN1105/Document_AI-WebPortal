import { AlertTriangle, Check, Code2, Copy, Eye } from "lucide-react";
import mermaid from "mermaid";
import { useEffect, useId, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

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
            background: "#0f0f0f",
            primaryColor: "#29150c",
            primaryBorderColor: "#ff6524",
            primaryTextColor: "#f5f5f5",
            lineColor: "#929292",
            secondaryColor: "#181818",
            tertiaryColor: "#262626",
            mainBkg: "#29150c",
            nodeBorder: "#ff6524",
            clusterBkg: "#181818",
            clusterBorder: "#6e6e6e",
            titleColor: "#f5f5f5",
            edgeLabelBackground: "#0f0f0f",
            actorBkg: "#29150c",
            actorBorder: "#ff6524",
            actorTextColor: "#f5f5f5",
            signalColor: "#929292",
            signalTextColor: "#f5f5f5",
            fontFamily: "Geist, -apple-system, sans-serif",
            fontSize: "13px",
          }
        : {
            background: "#FFFFFF",
            primaryColor: "#fff0e8",
            primaryBorderColor: "#bd3c04",
            primaryTextColor: "#171717",
            lineColor: "#696969",
            secondaryColor: "#f4f4f4",
            tertiaryColor: "#fafafa",
            fontFamily: "Geist, -apple-system, sans-serif",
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
    <div className="my-4 overflow-hidden border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sunken px-3.5 py-2">
        <span className="text-xs font-semibold text-soft">
          {displayTitle}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface min-h-9 px-3 text-[13px] font-medium text-soft transition-colors hover:bg-sunken"
          >
            {showCode ? <Eye className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
            {showCode ? pick("Diagram", "Xem sơ đồ") : pick("Source", "Xem mã")}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface min-h-9 px-3 text-[13px] font-medium text-soft transition-colors hover:bg-sunken"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-ok" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? pick("Copied", "Đã chép") : pick("Copy", "Chép")}
          </button>
        </div>
      </div>

      {showCode ? (
        <pre className="overflow-x-auto bg-code p-4 font-mono text-xs leading-relaxed text-code-ink">
          {cleanedChart}
        </pre>
      ) : error ? (
        <div className="space-y-2 p-4">
          <div className="flex items-center gap-2 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />
            <span>
              {pick(
                "Unable to render SVG for this diagram. Showing raw Mermaid source below.",
                "Không thể dựng SVG cho sơ đồ này. Hiển thị mã nguồn Mermaid bên dưới."
              )}
            </span>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-code p-3 font-mono text-xs text-code-ink">
            {cleanedChart}
          </pre>
        </div>
      ) : svg ? (
        <div
          className="mermaid-svg-host overflow-x-auto bg-surface p-5"
          dangerouslySetInnerHTML={{
            __html: svg.replace("<svg ", `<svg aria-label="${displayTitle.replace(/[&"<>]/g, "")}" `),
          }}
        />
      ) : (
        <div className="flex h-28 items-center justify-center text-xs text-faint">
          {pick("Rendering Mermaid diagram...", "Đang dựng sơ đồ Mermaid...")}
        </div>
      )}
    </div>
  );
}
