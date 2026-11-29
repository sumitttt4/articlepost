import * as React from "react"
import { cn } from "@/lib/utils"
import { DOW, MONTHS, daysDone, goalFor, isDone, monthStats, streak, today, type Habit, type TrackerState } from "@/lib/tracker"
import { Bar, CategoryBadge, TickButton, weekInk, weekSoft, weekVar } from "./bits"

type Toggle = (y: number, m: number, d: number, hid: string) => void

/** The month as a grid, laid out like the Google Sheet: weeks in colour, goal and progress per habit, daily totals underneath. */
export function MonthGrid({ s, y, m, onToggle, onEdit, active = true }: { s: TrackerState; y: number; m: number; onToggle: Toggle; onEdit: (h: Habit) => void; active?: boolean }) {
  const st = monthStats(s, y, m), now = today(), isCur = now.getFullYear() === y && now.getMonth() === m
  const weeks = st.weeks
  const wk = (d: number) => Math.ceil(d / 7)
  const n = s.habits.length
  const box = React.useRef<HTMLDivElement>(null)
  // Open on today's column, so a phone doesn't start at day 1 every time.
  React.useEffect(() => {
    const el = box.current
    if (!el || !active || !isCur || el.scrollWidth <= el.clientWidth) return
    const cell = el.querySelector<HTMLElement>(`[data-day="${now.getDate()}"]`)
    const sticky = el.querySelector<HTMLElement>("thead th")
    if (cell) el.scrollLeft = Math.max(0, cell.offsetLeft - (sticky?.offsetWidth ?? 0) - 3 * cell.offsetWidth)
  }, [y, m, isCur, n, active]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className="border-border overflow-x-auto rounded-xl border overscroll-x-contain">
      <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th colSpan={3} rowSpan={2} className="bg-card sticky left-0 z-20 border-b border-r px-2 text-left align-bottom md:px-3">
              <div className="grid grid-cols-[6.5rem] gap-2 py-2 text-[11px] font-semibold text-muted-foreground md:grid-cols-[minmax(9rem,12rem)_5.5rem_3.5rem]">
                <span>Habit</span><span className="hidden md:block">Category</span><span className="hidden text-right md:block">Goal</span>
              </div>
            </th>
            {weeks.map((w) => (
              <th key={w.week} colSpan={w.end - w.start + 1} className="border-b px-1 py-1.5 text-[11px] font-semibold" style={{ background: weekSoft(w.week), color: weekInk(w.week) }}>Week {w.week}</th>
            ))}
            <th rowSpan={2} className="bg-card border-b border-l px-3 text-[11px] font-semibold text-muted-foreground">Progress</th>
          </tr>
          <tr>
            {st.daily.map(({ day }) => {
              const dt = new Date(y, m, day), t = isCur && day === now.getDate()
              return (
                <th key={day} data-day={day} className="border-b px-[3px] pt-1 pb-1.5 font-medium" style={{ background: weekSoft(wk(day)) }}>
                  <span className={cn("block text-[10px] text-muted-foreground", t && "text-primary font-bold")}>{DOW[dt.getDay()].charAt(0)}</span>
                  <span className={cn("tabular-nums", t ? "text-primary font-bold" : "")} style={t ? undefined : { color: weekInk(wk(day)) }}>{day}</span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {st.perHabit.map(({ h, done, goal, pct }) => {
            const set = daysDone(s, y, m, h.id)
            return (
              <tr key={h.id} className="group">
                <th colSpan={3} scope="row" className="bg-card sticky left-0 z-10 border-r border-b px-2 py-1.5 text-left font-normal md:px-3">
                  <div className="grid grid-cols-[6.5rem] items-center gap-2 md:grid-cols-[minmax(9rem,12rem)_5.5rem_3.5rem]">
                    <button type="button" onClick={() => onEdit(h)} className="hover:text-primary min-w-0 cursor-pointer truncate text-left text-[13px] font-medium" title={`Edit ${h.name}`}>{h.name}</button>
                    <span className="hidden min-w-0 truncate md:block"><CategoryBadge cat={h.cat} /></span>
                    <span className="text-muted-foreground hidden text-right tabular-nums md:block">{goal}</span>
                  </div>
                </th>
                {st.daily.map(({ day }) => (
                  <td key={day} className="border-b px-[3px] py-1 text-center">
                    <TickButton on={set.includes(day)} color={weekVar(wk(day))} label={`${h.name}, ${MONTHS[m]} ${day}`} onClick={() => onToggle(y, m, day, h.id)} dim={new Date(y, m, day) > now} today={isCur && day === now.getDate()} />
                  </td>
                ))}
                <td className={cn("border-b border-l px-3 py-1 tabular-nums", done >= goal && "bg-(--wk5-soft)")}>
                  <div className="flex w-28 items-center gap-2">
                    <span className="w-12 shrink-0 text-[12px]">{done} / {goal}</span>
                    <Bar value={pct} color={done >= goal ? "var(--success)" : "var(--primary)"} />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className="text-[11px] text-muted-foreground tabular-nums">
          {[
            { label: "Daily completed", v: (d: (typeof st.daily)[number]) => d.count },
            { label: "Daily not completed", v: (d: (typeof st.daily)[number]) => n - d.count },
            { label: "Daily %", v: (d: (typeof st.daily)[number]) => `${Math.round(d.pct * 100)}` },
          ].map((row, i) => (
            <tr key={row.label}>
              <th colSpan={3} className="bg-muted sticky left-0 z-10 border-r px-2 py-1 text-left font-medium md:px-3">{row.label}</th>
              {st.daily.map((d) => (
                <td key={d.day} className="py-1 text-center" style={{ background: weekSoft(wk(d.day)) }}>{n ? row.v(d) : ""}</td>
              ))}
              <td className="bg-muted border-l px-3 py-1 font-medium text-foreground">{i === 0 ? `${st.done} / ${st.goal}` : i === 2 ? `${Math.round(st.pct * 100)}%` : ""}</td>
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  )
}

/** One day at a time: the easiest way to tick habits on a phone. */
export function DayList({ s, date, onToggle, onEdit }: { s: TrackerState; date: Date; onToggle: Toggle; onEdit: (h: Habit) => void }) {
  const y = date.getFullYear(), m = date.getMonth(), w = Math.ceil(date.getDate() / 7)
  return (
    <ul className="divide-border flex flex-col divide-y">
      {s.habits.map((h) => {
        const on = isDone(s, date, h.id), done = daysDone(s, y, m, h.id).length, g = goalFor(h, y, m), st = streak(s, h.id, date)
        return (
          <li key={h.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-3">
            <TickButton size="lg" on={on} color={weekVar(w)} label={h.name} onClick={() => onToggle(y, m, date.getDate(), h.id)} />
            <div className="min-w-0">
              <button type="button" onClick={() => onEdit(h)} className="hover:text-primary block max-w-full cursor-pointer truncate text-left font-medium">{h.name}</button>
              <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-2 text-xs">
                <CategoryBadge cat={h.cat} /><span className="tabular-nums">{done} of {g} days this month</span>
              </div>
            </div>
            <div className="text-right text-xs text-muted-foreground tabular-nums">
              <div className="text-foreground text-base font-semibold">{st}</div>streak
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function useNarrow() {
  const [narrow, set] = React.useState(() => typeof window !== "undefined" && window.innerWidth < 900)
  React.useEffect(() => { const f = () => set(window.innerWidth < 900); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f) }, [])
  return narrow
}
