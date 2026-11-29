import * as React from "react"
import { Plus, X } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { daysIn, mkey, uid, type TrackerState } from "@/lib/tracker"
import { TickButton, weekInk, weekSoft, weekVar } from "./bits"

type Update = (fn: (d: TrackerState) => void) => void

/** The sheet's "Weekly habits" section: a short list for each week, each ticked once. */
export function WeeklyHabits({ s, y, m, update }: { s: TrackerState; y: number; m: number; update: Update }) {
  const k = mkey(y, m), weeks = Math.ceil(daysIn(y, m) / 7)
  const lists = s.weekly?.[k] ?? {}
  const all = Object.values(lists).flat(), done = all.filter((x) => x.done).length
  return (
    <Card>
      <CardHeader>
        <CardTitle>Weekly habits</CardTitle>
        <CardDescription>Things you do once a week. {all.length ? `${done} of ${all.length} done this month.` : "Add one to any week."}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: weeks }, (_, i) => <WeekColumn key={i} week={i + 1} items={lists[String(i + 1)] ?? []} update={update} mk={k} />)}
        </div>
      </CardContent>
    </Card>
  )
}

function WeekColumn({ week, items, update, mk }: { week: number; items: { id: string; name: string; done: boolean }[]; update: Update; mk: string }) {
  const [draft, setDraft] = React.useState("")
  const done = items.filter((x) => x.done).length
  const edit = (fn: (list: { id: string; name: string; done: boolean }[]) => void) => update((d) => {
    d.weekly ??= {}; d.weekly[mk] ??= {}; const list = (d.weekly[mk][String(week)] ??= []); fn(list)
  })
  return (
    <div className="bg-card flex min-w-0 flex-col overflow-hidden rounded-xl border" style={{ borderColor: weekSoft(week) }}>
      <div className="flex items-baseline justify-between px-3 py-2" style={{ background: weekSoft(week), color: weekInk(week) }}>
        <span className="text-sm font-semibold">Week {week}</span>
        <span className="text-xs tabular-nums">{done} / {items.length}</span>
      </div>
      <ul className="flex flex-col gap-1 p-2">
        {items.map((it) => (
          <li key={it.id} className="group flex items-center gap-2 rounded-lg px-1 py-1">
            <TickButton on={it.done} color={weekVar(week)} label={it.name} onClick={() => edit((l) => { const x = l.find((z) => z.id === it.id); if (x) x.done = !x.done })} />
            <span className={"min-w-0 flex-1 truncate text-sm " + (it.done ? "text-muted-foreground line-through" : "")} title={it.name}>{it.name}</span>
            <button type="button" aria-label={`Remove ${it.name}`} onClick={() => edit((l) => { const i = l.findIndex((z) => z.id === it.id); if (i >= 0) l.splice(i, 1) })} className="text-muted-foreground hover:text-foreground grid size-6 cursor-pointer place-items-center rounded-md opacity-60 hover:opacity-100">
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        <li>
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const name = draft.trim(); if (!name) return; edit((l) => l.push({ id: uid(), name: name.slice(0, 60), done: false })); setDraft("") }}>
            <Input id={`weekly-${week}`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a weekly habit" aria-label={`Add a weekly habit to week ${week}`} className="h-8 text-sm" />
            <Button type="submit" size="icon-sm" variant="ghost" aria-label="Add" disabled={!draft.trim()}><Plus /></Button>
          </form>
        </li>
      </ul>
    </div>
  )
}

/** Just the current week's weekly habits, for the Today screen. */
export function ThisWeek({ s, date, update }: { s: TrackerState; date: Date; update: Update }) {
  const k = mkey(date.getFullYear(), date.getMonth()), week = Math.ceil(date.getDate() / 7)
  const items = s.weekly?.[k]?.[String(week)] ?? []
  return (
    <section aria-label="This week's weekly habits" className="flex flex-col gap-2">
      <h2 className="text-muted-foreground px-1 text-sm font-medium">Weekly habits for week {week}</h2>
      <WeekColumn week={week} items={items} update={update} mk={k} />
    </section>
  )
}
