const ICONS = {
  /** Lines of code being read top to bottom. */
  read: ["1111100", "0000000", "0111111", "0000000", "0111100", "0000000", "1111000"],
  /** A stack that builds from the base. */
  stack: ["0001000", "0011100", "0000000", "0111110", "0000000", "1111111", "1111111"],
  check: ["0000001", "0000011", "0000110", "1001100", "1111000", "0110000", "0000000"],
  languages: ["0100010", "1000001", "0000000", "1000001", "0000000", "1000001", "0100010"],
  diagram: ["0011100", "0011100", "0001000", "0111110", "0100010", "1110111", "1110111"],
  changed: ["0000000", "0001000", "0001000", "0111110", "0001000", "0001000", "0111110"],
  progress: ["0000001", "0000001", "0001001", "0001001", "0101001", "0101001", "1111111"],
  key: ["0111000", "1000100", "1000100", "0111000", "0010000", "0011100", "0010000"],
  graph: ["1100011", "1100011", "0010100", "0001000", "0010100", "1100011", "1100011"],
} as const;

export type PixelIconName = keyof typeof ICONS;

/** Dot-matrix pictogram. Lit dots pulse in the order the picture would be drawn. */
export function PixelIcon({ name, sweep = "down" }: { name: PixelIconName; sweep?: "down" | "up" | "across" }) {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" className="text-accent">
      {ICONS[name].flatMap((row, y) =>
        Array.from(row, (dot, x) => {
          const order = sweep === "down" ? y + x * 0.25 : sweep === "up" ? 6 - y + x * 0.25 : x + y * 0.25;
          return (
            <g key={`${x}-${y}`} transform={`translate(${x * 8 + 1} ${y * 8 + 1})`} fill="currentColor">
              {/* The base dot keeps the picture readable between pulses. */}
              <rect width="5" height="5" opacity={dot === "1" ? 0.5 : 0.1} />
              {dot === "1" && (
                <rect
                  width="5"
                  height="5"
                  className="pixel"
                  style={{ animationDelay: `${order * 0.16 - 2.4}s` }}
                />
              )}
            </g>
          );
        })
      )}
    </svg>
  );
}
