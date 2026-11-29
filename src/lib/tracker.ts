import * as React from "react"

export const CATEGORIES = ["Health", "Study", "Mind", "Work", "Personal", "Other"] as const
export type Category = (typeof CATEGORIES)[number]
export const CATEGORY_TONE: Record<string, "fern" | "ocean" | "iris" | "sun" | "clay"> = {
  Health: "fern", Study: "ocean", Mind: "iris", Work: "sun", Personal: "clay", Other: "ocean",
}
export const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"]
export const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]

export type Habit = { id: string; name: string; cat: string; goal: number }
export type Checks = Record<string, Record<string, number[]>>
export type WeeklyItem = { id: string; name: string; done: boolean }
/** Weekly habits, as in the sheet's "Weekly habits" section: a short list per week of the month. */
export type Weekly = Record<string, Record<string, WeeklyItem[]>>
/** month: the month the sheet shows ("YYYY-MM"). writeUrl: the sheet's Apps Script web app, for saving back. */
export type SheetLink = { id: string; url: string; auto: boolean; last?: string; month?: string; writeUrl?: string; lastPush?: string }
export type TrackerState = { habits: Habit[]; checks: Checks; weekly?: Weekly; sheet?: SheetLink; example?: boolean }

const KEY = "habit-tracker-hub-v1"
export const uid = () => "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const mkey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`
export const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
export const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()) }
export const sameDay = (a: Date, b: Date) => +a === +b

const SUGGESTED: [string, string, number][] = [
  ["Wake up at 5", "Health", 25], ["Drink 8 glasses of water", "Health", 28], ["Exercise for 30 minutes", "Health", 20],
  ["Read 10 pages of a book", "Mind", 25], ["Meditate for 10 minutes", "Mind", 20], ["Review class notes", "Study", 22],
  ["Plan next day’s schedule", "Personal", 25], ["Get at least 7 hours of sleep", "Health", 25],
]
export const suggestedHabits = (): Habit[] => SUGGESTED.map(([name, cat, goal]) => ({ id: uid(), name, cat, goal }))

function exampleState(): TrackerState {
  const t = today(), k = mkey(t.getFullYear(), t.getMonth()), habits = suggestedHabits(), checks: Checks = { [k]: {} }
  const rates = [0.8, 0.9, 0.55, 0.75, 0.6, 0.7, 0.8, 0.65]
  habits.forEach((h, i) => {
    const arr: number[] = []
    for (let d = 1; d < t.getDate(); d++) if (((i * 37 + d * 53) % 100) / 100 < rates[i]) arr.push(d)
    checks[k][h.id] = arr
  })
  const weekly: Weekly = { [k]: { "1": [
    { id: uid(), name: "Clean my room", done: t.getDate() > 7 },
    { id: uid(), name: "Call family", done: t.getDate() > 7 },
    { id: uid(), name: "Plan meals for the week", done: false },
  ] } }
  return { habits, checks, weekly, example: true }
}
export const isValid = (s: unknown): s is TrackerState =>
  !!s && typeof s === "object" && Array.isArray((s as TrackerState).habits) && !!(s as TrackerState).checks && typeof (s as TrackerState).checks === "object"

function readLocal(): TrackerState | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return isValid(s) ? s : null } catch { return null }
}
function writeLocal(s: TrackerState) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage blocked */ } }
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

/* ---------- queries ---------- */
export function daysDone(s: TrackerState, y: number, m: number, hid: string) { return s.checks[mkey(y, m)]?.[hid] ?? [] }
export function isDone(s: TrackerState, date: Date, hid: string) { return daysDone(s, date.getFullYear(), date.getMonth(), hid).includes(date.getDate()) }
export function goalFor(h: Habit, y: number, m: number) { return Math.min(h.goal || 1, daysIn(y, m)) }
export function streak(s: TrackerState, hid: string, from: Date) {
  const d = new Date(from)
  if (!isDone(s, d, hid)) d.setDate(d.getDate() - 1)
  let n = 0
  while (n < 3660 && isDone(s, d, hid)) { n++; d.setDate(d.getDate() - 1) }
  return n
}
export function monthStats(s: TrackerState, y: number, m: number) {
  const days = daysIn(y, m), n = s.habits.length
  const perHabit = s.habits.map((h) => { const done = daysDone(s, y, m, h.id).length, goal = goalFor(h, y, m); return { h, done, goal, pct: Math.min(1, done / goal) } })
  const done = perHabit.reduce((a, x) => a + x.done, 0), goal = perHabit.reduce((a, x) => a + x.goal, 0)
  const daily = Array.from({ length: days }, (_, i) => { const c = s.habits.filter((h) => daysDone(s, y, m, h.id).includes(i + 1)).length; return { day: i + 1, count: c, pct: n ? c / n : 0 } })
  const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, w) => {
    const start = w * 7 + 1, end = Math.min(days, start + 6)
    const c = daily.slice(start - 1, end).reduce((a, x) => a + x.count, 0), cap = n * (end - start + 1)
    return { week: w + 1, start, end, pct: cap ? c / cap : 0 }
  })
  const cats: Record<string, { done: number; goal: number }> = {}
  perHabit.forEach((x) => { const c = (cats[x.h.cat] ??= { done: 0, goal: 0 }); c.done += x.done; c.goal += x.goal })
  return { days, perHabit, done, goal, pct: goal ? Math.min(1, done / goal) : 0, daily, weeks, cats }
}

/* ---------- store with autosave (browser, plus the viewer's Claude account when the page runs as an artifact) ---------- */
type SaveState = "example" | "local" | "account" | "saving" | "connecting" | "error"
type Db = { collection(p: string): { doc(id: string): DocRef } }
type DocRef = { set(d: Record<string, unknown>): Promise<void>; onSnapshot(next: (s: { exists: boolean; data(): unknown }) => void, err?: (e: unknown) => void): () => void }
type ClaudeWindow = Window & { claude?: { use(name: string): Promise<unknown> } }

export function useTracker() {
  const [state, setState] = React.useState<TrackerState>(() => readLocal() ?? exampleState())
  const [save, setSave] = React.useState<SaveState>(() => (readLocal() ? "local" : "example"))
  const cloud = React.useRef<{ ref: DocRef | null; ready: boolean; timer: number | null; writing: boolean; dirty: boolean; latest: TrackerState }>({ ref: null, ready: false, timer: null, writing: false, dirty: false, latest: state })

  const flush = React.useCallback(() => {
    const c = cloud.current
    c.timer = null
    if (!c.ref || c.writing || !c.dirty) return
    c.writing = true; c.dirty = false
    const body = clone(c.latest) as Record<string, unknown>; delete body.example
    c.ref.set(body).then(
      () => { c.writing = false; if (c.dirty) flush(); else setSave("account") },
      () => { c.writing = false; c.dirty = true; setSave("error"); window.setTimeout(flush, 2000 + Math.random() * 1000) },
    )
  }, [])

  const commit = React.useCallback((next: TrackerState) => {
    const c = cloud.current
    c.latest = next
    setState(next)
    if (next.example) return
    writeLocal(next)
    if (!c.ready) { setSave("local"); return }
    c.dirty = true; setSave("saving")
    if (c.timer) window.clearTimeout(c.timer)
    c.timer = window.setTimeout(flush, 500)
  }, [flush])

  /** Apply a change; the first real change replaces the example ticks with the person's own. */
  const update = React.useCallback((fn: (draft: TrackerState) => void) => {
    const draft = clone(cloud.current.latest)
    if (draft.example) { draft.checks = {}; draft.weekly = {}; draft.example = false }
    fn(draft)
    commit(draft)
  }, [commit])

  React.useEffect(() => {
    const w = window as ClaudeWindow
    if (!w.claude?.use) return
    let unsub: (() => void) | undefined, cancelled = false
    ;(async () => {
      const [db, user] = (await Promise.all([w.claude!.use("db"), w.claude!.use("user")])) as [Db | null, { id(): Promise<string | null> } | null]
      if (!db || !user || cancelled) return
      const id = await user.id()
      if (!id || cancelled) return
      const c = cloud.current
      c.ref = db.collection("data/users/" + id).doc("tracker")
      setSave("connecting")
      let first = true
      const to = window.setTimeout(() => { if (first) setSave(c.latest.example ? "example" : "local") }, 10000)
      unsub = c.ref.onSnapshot((snap) => {
        window.clearTimeout(to)
        if (first) {
          first = false; c.ready = true
          if (snap.exists && isValid(snap.data())) { const d = clone(snap.data() as TrackerState); d.example = false; c.latest = d; setState(d); writeLocal(d); setSave("account") }
          else if (!c.latest.example) { c.dirty = true; flush() }
          else setSave("example")
          return
        }
        if (c.timer || c.writing || c.dirty) return
        if (snap.exists && isValid(snap.data())) { const d = clone(snap.data() as TrackerState); d.example = false; c.latest = d; setState(d); writeLocal(d) }
      }, () => { window.clearTimeout(to); c.ready = false; setSave("local") })
    })().catch(() => {})
    return () => { cancelled = true; unsub?.() }
  }, [flush])

  return { state, save, update, replace: (s: TrackerState) => commit({ ...clone(s), example: false }), cloudReady: () => cloud.current.ready }
}
