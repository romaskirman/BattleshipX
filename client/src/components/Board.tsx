import { cn } from "@/lib/utils";

export type CellVisual =
  | "empty"
  | "ship"
  | "hit"
  | "miss"
  | "sunk"
  | "preview-valid"
  | "preview-invalid";

// Controls the target cell size (in px) the board grows to on wide screens.
// The board never exceeds its parent's width (see `min(100%, ...)` below), so
// it shrinks gracefully on narrow/mobile viewports regardless of scale.
export type BoardScale = "lg" | "md" | "sm";

const SCALE_CONFIG: Record<BoardScale, { cell: number; label: number; labelText: string }> = {
  lg: { cell: 46, label: 26, labelText: "text-xs" },
  md: { cell: 36, label: 22, labelText: "text-[11px]" },
  sm: { cell: 28, label: 18, labelText: "text-[10px]" },
};

interface BoardProps {
  size: number;
  cells: CellVisual[][]; // [y][x]
  onCellClick?: (x: number, y: number) => void;
  onCellEnter?: (x: number, y: number) => void;
  onCellLeave?: () => void;
  interactive?: boolean;
  variant?: "own" | "target";
  className?: string;
  animatedKey?: string | null; // "x,y" of the most recent shot, for a pop-in animation
  scale?: BoardScale;
}

const COL_LABELS = "ABCDEFGHIJKLMN".split("");

export function Board({
  size,
  cells,
  onCellClick,
  onCellEnter,
  onCellLeave,
  interactive = false,
  variant = "own",
  className,
  animatedKey,
  scale = "lg",
}: BoardProps) {
  const { cell: cellPx, label: labelPx, labelText } = SCALE_CONFIG[scale];
  // Total gaps across the grid: `size` columns of cells + 1 label column
  // means `size` gaps between the (size + 1) columns.
  const idealWidthPx = labelPx + size * cellPx + size * 3;
  return (
    <div
      className={cn("select-none mx-auto", className)}
      style={{ width: `min(100%, ${idealWidthPx}px)` }}
      data-testid={`board-${variant}`}
    >
      <div
        className="grid gap-[3px]"
        style={{
          gridTemplateColumns: `${labelPx}px repeat(${size}, minmax(0, 1fr))`,
        }}
      >
        <div />
        {Array.from({ length: size }).map((_, x) => (
          <div
            key={`col-${x}`}
            className={cn("text-center font-mono text-muted-foreground leading-none pb-1", labelText)}
            data-testid={`label-col-${x}`}
          >
            {COL_LABELS[x] ?? x + 1}
          </div>
        ))}
        {Array.from({ length: size }).map((_, y) => (
          <div key={`row-${y}`} className="contents">
            <div className={cn("flex items-center justify-center font-mono text-muted-foreground leading-none", labelText)}>
              {y + 1}
            </div>
            {Array.from({ length: size }).map((_, x) => {
              const state = cells[y]?.[x] ?? "empty";
              const isAnimated = animatedKey === `${x},${y}`;
              return (
                <button
                  key={`cell-${x}-${y}`}
                  type="button"
                  disabled={!interactive}
                  data-testid={`cell-${variant}-${x}-${y}`}
                  onClick={() => onCellClick?.(x, y)}
                  onMouseEnter={() => onCellEnter?.(x, y)}
                  onMouseLeave={() => onCellLeave?.()}
                  className={cn(
                    "aspect-square rounded-[3px] border transition-colors duration-100",
                    "flex items-center justify-center relative",
                    cellClasses(state, variant),
                    interactive && state === "empty" && "cursor-crosshair",
                    !interactive && "cursor-default",
                  )}
                >
                  <CellMark state={state} pop={isAnimated} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function cellClasses(state: CellVisual, variant: "own" | "target"): string {
  switch (state) {
    case "empty":
      return variant === "target"
        ? "bg-[hsl(var(--board-water))] border-[hsl(var(--board-grid))] hover:bg-[hsl(var(--board-water-hover))]"
        : "bg-[hsl(var(--board-water))] border-[hsl(var(--board-grid))]";
    case "ship":
      return "bg-[hsl(var(--board-ship))] border-[hsl(var(--board-ship))]";
    case "hit":
      return "bg-[hsl(var(--destructive))] border-[hsl(var(--destructive))]";
    case "miss":
      return "bg-[hsl(var(--board-water))] border-[hsl(var(--board-grid))]";
    case "sunk":
      return "bg-[hsl(var(--board-sunk))] border-[hsl(var(--board-sunk))]";
    case "preview-valid":
      return "bg-[hsl(var(--primary)/0.45)] border-[hsl(var(--primary))]";
    case "preview-invalid":
      return "bg-[hsl(var(--destructive)/0.4)] border-[hsl(var(--destructive))]";
    default:
      return "bg-[hsl(var(--board-water))] border-[hsl(var(--board-grid))]";
  }
}

function CellMark({ state, pop }: { state: CellVisual; pop: boolean }) {
  if (state === "hit" || state === "sunk") {
    return (
      <span
        className={cn(
          "block w-[55%] h-[55%] rounded-full bg-white/90 dark:bg-white/95",
          pop && "ping-hit",
        )}
      />
    );
  }
  if (state === "miss") {
    return <span className={cn("block w-[30%] h-[30%] rounded-full bg-muted-foreground/50", pop && "ping-hit")} />;
  }
  return null;
}
