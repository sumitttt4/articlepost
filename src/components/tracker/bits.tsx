import { cn } from "@/lib/utils"
import { CATEGORY_TONE } from "@/lib/tracker"
import { ToneBadge } from "@/components/ui/tone-badge"

export const weekVar = (w: number) => `var(--wk${Math.min(5, Math.max(1, w))})`
export const weekSoft = (w: number) => `var(--wk${Math.min(5, Math.max(1, w))}-soft)`
export const weekInk = (w: number) => `var(--wk${Math.min(5, Math.max(1, w))}-ink)`

export function Ring({ value, color, size = 76, stroke = 9, label, className }: { value: number; color: string; size?: number; stroke?: number; label?: string; className?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value))
  return (
    <div className={cn("relative grid shrink-0 place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v * 100)}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 400ms var(--ease-out)" }} />
      </svg>
      <span className="absolute text-sm font-semibold tabular-nums">{Math.round(v * 100)}%</span>
    </div>
  )
}

export function CategoryBadge({ cat }: { cat: string }) {
  return <ToneBadge tone={CATEGORY_TONE[cat] ?? "ocean"}>{cat}</ToneBadge>
}

export function Bar({ value, color = "var(--primary)", className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("bg-muted h-1.5 w-full overflow-hidden rounded-full", className)}>
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, background: color }} />
    </div>
  )
}

export const Check = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
)

/** A tick box for one habit on one day. */
export function TickButton({ on, onClick, label, color, size = "sm", dim, today }: { on: boolean; onClick: () => void; label: string; color: string; size?: "sm" | "lg"; dim?: boolean; today?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid cursor-pointer place-items-center border-[1.5px] transition-[background-color,border-color,transform] duration-150 ease-(--ease-out) active:scale-90 touch-manipulation",
        size === "sm" ? "size-6 rounded-[7px]" : "size-11 rounded-xl",
        dim && !on && "opacity-50",
        today && "ring-primary/25 ring-2 ring-offset-1 ring-offset-card",
      )}
      style={{ borderColor: on ? color : "var(--border)", background: on ? color : "transparent", color: "#fff" }}
    >
      <Check className={cn(size === "sm" ? "size-3.5" : "size-5", "transition-[opacity,transform] duration-150", on ? "opacity-100" : "scale-75 opacity-0")} />
    </button>
  )
}
