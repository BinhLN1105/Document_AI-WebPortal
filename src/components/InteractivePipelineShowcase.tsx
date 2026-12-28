import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  FileCode2,
  GitBranch,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "../lib/i18n";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

interface PipelineStage {
  id: string;
  step: string;
  label: string;
  icon: typeof FileCode2;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  terminalLines: Array<{ tag: string; isAccent?: boolean; text: string }>;
}

export function InteractivePipelineShowcase() {
  const { pick } = useLanguage();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const stages: PipelineStage[] = [
    {
      id: "ast",
      step: "1",
      label: "Tree-sitter AST",
      icon: FileCode2,
      summary: pick(
        "Parse functions, classes, and routes into a deterministic call graph while skipping dataset, test, and auto-generated noise.",
        "Phân tích chính xác từng hàm, class và route thành đồ thị gọi hàm, tự động loại bỏ thư mục dataset, test và mã sinh tự động."
      ),
      metrics: [
        { label: pick("Extracted nodes", "Nodes trích xuất"), value: "333 functions" },
        { label: pick("Languages", "Ngôn ngữ"), value: "TS · Py · Java · C#" },
        { label: pick("Parse time", "Thời gian parse"), value: "180 ms" },
      ],
      terminalLines: [
        { tag: "CLONE", text: "git clone --depth 1 github.com/org/code-similarity-detection (main)" },
        { tag: "PARSE", isAccent: true, text: "Tree-sitter extracted 333 core AST nodes across src/backend & src/frontend" },
        { tag: "FILTER", text: "Skipped dataset/, tests/, experiments/, and auto-generated headers" },
      ],
    },
    {
      id: "topo",
      step: "2",
      label: pick("Topological Waves", "Sóng tô-pô"),
      icon: Layers,
      summary: pick(
        "Condense recursive cycles with Tarjan SCC and execute independent leaf batches in parallel before documenting parent callers.",
        "Nén chu trình đệ quy bằng Tarjan SCC và chạy song song các lô hàm lá trước khi viết tài liệu cho hàm cha."
      ),
      metrics: [
        { label: pick("Execution waves", "Làn xử lý"), value: "Wave 1/6 -> 6/6" },
        { label: pick("Parallelism", "Song song"), value: "2-3 batches/wave" },
        { label: pick("Cycle safety", "Gỡ đệ quy"), value: "Tarjan SCC" },
      ],
      terminalLines: [
        { tag: "WAVE 1/6", text: "Running batch_1 (Core Tokenizer, 6 nodes) || batch_2 (Matching Engine, 6 nodes)" },
        { tag: "WAVE 2/6", text: "Injecting verified child summaries into Graph-Lookup context..." },
        { tag: "PROGRESS", isAccent: true, text: "RAM fast-path updated -> 62% (12/20 batches) with 0 DB poll queries" },
      ],
    },
    {
      id: "verifier",
      step: "3",
      label: pick("AI Harness Verifier", "Kiểm duyệt AI Harness"),
      icon: ShieldCheck,
      summary: pick(
        "Verify every cited symbol against the AST code map, scan for prompt leakage, and compile Mermaid diagrams on the server.",
        "Đối chiếu từng ký hiệu với Code Map AST, quét rò rỉ system prompt và biên dịch cú pháp sơ đồ Mermaid ngay trên server."
      ),
      metrics: [
        { label: "Hallucination", value: "0.00%" },
        { label: pick("Mermaid parser", "Biên dịch Mermaid"), value: "Headless AST" },
        { label: "Self-check", value: pick("Retry + fallback", "Tự sửa + dự phòng") },
      ],
      terminalLines: [
        { tag: "VERIFY", isAccent: true, text: "Symbol check: 142/142 identifiers matched Code Map AST" },
        { tag: "MERMAID", text: "mermaid.parse(flowchart TD) -> OK (0 syntax errors)" },
        { tag: "GUARD", text: "Prompt leakage scan: CLEAN, source_node_ids integrity: PASS" },
      ],
    },
    {
      id: "delivery",
      step: "4",
      label: pick("RAG API & Portal", "API RAG & Portal"),
      icon: Sparkles,
      summary: pick(
        "Deliver normalized JSON with core-focused overview.md, ETag 304 caching, dual storage recovery, and per-key quotas.",
        "Trả JSON chuẩn hóa kèm overview.md tập trung phần lõi, bộ nhớ đệm ETag 304, lưu trữ kép và hạn mức riêng từng khóa."
      ),
      metrics: [
        { label: pick("Generated docs", "Tài liệu sinh"), value: "334 Markdown files" },
        { label: pick("Cache", "Bộ nhớ đệm"), value: "HTTP 304 ETag" },
        { label: pick("Auth", "Xác thực"), value: "SHA-256 API key" },
      ],
      terminalLines: [
        { tag: "DONE", isAccent: true, text: "Job doc_job_1798348821626_3efb43 completed (overview.md + 333 fn docs)" },
        { tag: "STORAGE", text: "Persisted to local NVMe and Supabase backup (Dual Storage)" },
        { tag: "HTTP 304", text: "GET /api/v1/docs/jobs/:id -> ETag matched (0 bytes re-sent)" },
      ],
    },
  ];

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % stages.length);
    }, 4800);
    return () => clearInterval(timer);
  }, [paused, stages.length]);

  const stage = stages[activeIdx]!;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl border border-white/[0.12] bg-[#161A23] shadow-[0_28px_80px_-24px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      {/* Window Top Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.09] bg-[#1B202C] px-4 py-3">
        <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
          <GitBranch className="h-3.5 w-3.5 text-[#3ECF8E]" />
          <span>codedoc-engine / pipeline-trace</span>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="cursor-pointer rounded-md border border-white/[0.1] bg-[#11151E] px-2.5 py-1 font-mono text-xs text-slate-300 transition-colors hover:border-white/[0.2] hover:text-white"
        >
          {paused ? pick("Resume", "Tiếp tục") : pick("Pause", "Tạm dừng")}
        </button>
      </div>

      {/* Connected Stage Selector Tabs */}
      <div className="grid grid-cols-2 border-b border-white/[0.09] bg-[#131720] sm:grid-cols-4" role="tablist">
        {stages.map((item, idx) => {
          const Icon = item.icon;
          const isActive = idx === activeIdx;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveIdx(idx);
                setPaused(true);
              }}
              className={`relative flex cursor-pointer items-center gap-2 px-4 py-3 text-left transition-colors focus-visible:outline-none ${
                isActive
                  ? "bg-white/[0.03] text-white"
                  : "text-slate-400 hover:bg-white/[0.02] hover:text-slate-200"
              }`}
            >
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  isActive ? "text-[#3ECF8E]" : "text-slate-500"
                }`}
              >
                {item.step}.
              </span>
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`}
              />
              <span className="truncate text-xs font-medium">{item.label}</span>
              {isActive && (
                <motion.div
                  layoutId="pipeline-active-tab"
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#3ECF8E]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Interactive Split Visualization */}
      <div className="grid grid-cols-1 divide-y divide-white/[0.09] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: SVG Call Graph */}
        <div className="relative flex flex-col justify-between bg-[#121620] p-5 lg:col-span-5">
          <div>
            <div className="mb-3 text-xs font-medium text-slate-400">
              {pick("Bottom-up dependency graph", "Đồ thị phụ thuộc Bottom-Up")}
            </div>

            <svg
              viewBox="0 0 340 190"
              className="h-44 w-full select-none"
              aria-label={pick("AST Bottom-Up pipeline graph", "Sơ đồ luồng phân tích AST Bottom-Up")}
            >
              {[
                { d: "M 72 42 C 110 42, 118 76, 150 76", active: activeIdx >= 0 },
                { d: "M 72 96 L 150 96", active: activeIdx >= 0 },
                { d: "M 72 150 C 110 150, 118 116, 150 116", active: activeIdx >= 1 },
                { d: "M 220 86 C 244 86, 248 96, 268 96", active: activeIdx >= 2 },
                { d: "M 220 106 C 244 106, 248 96, 268 96", active: activeIdx >= 2 },
              ].map((edge, idx) => (
                <g key={idx}>
                  <path
                    d={edge.d}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                  {edge.active && (
                    <motion.path
                      d={edge.d}
                      fill="none"
                      stroke="#3ECF8E"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeDasharray="5 6"
                      initial={{ strokeDashoffset: 33, opacity: 0.5 }}
                      animate={{ strokeDashoffset: 0, opacity: 0.95 }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "linear",
                      }}
                    />
                  )}
                </g>
              ))}

              {[
                { y: 26, label: "tokenizer" },
                { y: 80, label: "matching" },
                { y: 134, label: "pipeline" },
              ].map((node, i) => (
                <g key={node.label}>
                  <rect
                    x="8"
                    y={node.y}
                    width="64"
                    height="30"
                    rx="6"
                    fill={activeIdx === 0 ? "#1E2534" : "#171C28"}
                    stroke={activeIdx === 0 ? "#60A5FA" : "rgba(255,255,255,0.16)"}
                    strokeWidth="1.1"
                  />
                  <text
                    x="40"
                    y={node.y + 19}
                    textAnchor="middle"
                    fill={activeIdx === 0 ? "#FFFFFF" : "#CBD5E1"}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.label}
                  </text>
                  {i === 0 && (
                    <text
                      x="40"
                      y="16"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Wave 1
                    </text>
                  )}
                </g>
              ))}

              <g>
                <text
                  x="185"
                  y="55"
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  AI Harness
                </text>
                <rect
                  x="150"
                  y="66"
                  width="70"
                  height="60"
                  rx="8"
                  fill={activeIdx === 1 || activeIdx === 2 ? "#1C2433" : "#171C28"}
                  stroke={
                    activeIdx === 2
                      ? "#3ECF8E"
                      : activeIdx === 1
                        ? "#60A5FA"
                        : "rgba(255,255,255,0.16)"
                  }
                  strokeWidth="1.3"
                />
                <text
                  x="185"
                  y="93"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Verifier
                </text>
                <text
                  x="185"
                  y="109"
                  textAnchor="middle"
                  fill="#3ECF8E"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  0% Halluc.
                </text>
              </g>

              <g>
                <text
                  x="301"
                  y="64"
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Output
                </text>
                <rect
                  x="268"
                  y="73"
                  width="66"
                  height="46"
                  rx="8"
                  fill={activeIdx === 3 ? "#1C2433" : "#171C28"}
                  stroke={activeIdx === 3 ? "#3ECF8E" : "rgba(255,255,255,0.16)"}
                  strokeWidth="1.3"
                />
                <text
                  x="301"
                  y="94"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  docs.md
                </text>
                <text
                  x="301"
                  y="108"
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  + SVG
                </text>
              </g>
            </svg>
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-white/[0.08] pt-3 text-xs text-slate-400">
            <span>{pick("Automated test suite", "Kiểm thử tự động Backend")}</span>
            <span className="font-mono font-semibold text-[#3ECF8E] tabular-nums">164/164 PASS</span>
          </div>
        </div>

        {/* Right: Stage Details & Terminal Output */}
        <div className="flex flex-col justify-between p-5 lg:col-span-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={stage.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="space-y-4"
            >
              <div>
                <h3 className="text-base font-semibold tracking-tight text-white">
                  {stage.label}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {stage.summary}
                </p>
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-lg border border-white/[0.08] bg-[#10141D]">
                {stage.metrics.map((m) => (
                  <div key={m.label} className="px-3 py-2.5">
                    <div className="text-xs text-slate-400">{m.label}</div>
                    <div className="mt-0.5 truncate font-mono text-xs font-semibold text-white tabular-nums">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-white/[0.09] bg-[#0D1018] p-3.5 font-mono text-xs leading-relaxed">
                {stage.terminalLines.map((line, i) => (
                  <motion.div
                    key={`${stage.id}-${i}`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05, duration: 0.18, ease: EASE_OUT }}
                    className="flex items-start gap-2.5 py-1"
                  >
                    <span
                      className={`shrink-0 font-semibold ${
                        line.isAccent ? "text-[#3ECF8E]" : "text-sky-400"
                      }`}
                    >
                      [{line.tag}]
                    </span>
                    <span className="text-slate-200">{line.text}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-4 flex items-center justify-between border-t border-white/[0.09] pt-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#3ECF8E]" />
              {pick("Compatible with Team 2.2 RAG contract", "Tương thích hợp đồng API Nhóm 2.2 RAG")}
            </span>
            <span className="font-mono text-slate-400">POST /analyze -&gt; GET /jobs/:id</span>
          </div>
        </div>
      </div>
    </div>
  );
}
