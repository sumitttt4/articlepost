import * as React from "react"
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Sheet } from "lucide-react"
import { toast } from "sonner"
import { Toaster } from "@/components/ui/sonner"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ChatWindow } from "@/components/ui/chat-window"
import { CATEGORIES, DOW, MONTHS, isValid, mkey, monthStats, suggestedHabits, today, uid, useTracker, type Habit, type TrackerState } from "@/lib/tracker"
import { fetchSheet, isScriptUrl, mergeSheet, monthSnapshot, scriptError, scriptInfo, scriptSave, sheetError, sheetIdFrom } from "@/lib/sheets"
import scriptCode from "../apps-script/Code.gs?raw"
import { makeCoach } from "@/lib/coach"
import { Bar, Ring, weekInk, weekSoft, weekVar } from "@/components/tracker/bits"
import { CategoryChart, DailyChart } from "@/components/tracker/charts"
import { DayList, MonthGrid, useNarrow } from "@/components/tracker/grid"
import { WeeklyHabits } from "@/components/tracker/weekly"

type ClaudeWindow = Window & { claude?: { use(name: string): Promise<unknown> } }
const claudeUse = (name: string) => { const w = window as ClaudeWindow; return w.claude?.use ? w.claude.use(name).catch(() => null) : Promise.resolve(null) }

const SAVE_TEXT = { example: "Example data, not saved yet", local: "Saved in this browser", account: "Saved to your account", saving: "Saving…", connecting: "Connecting…", error: "Saved in this browser. Account sync will retry" } as const

export default function App() {
  const { state: s, save, update, replace } = useTracker()
  const narrow = useNarrow()
  const now = today()
  const [ym, setYm] = React.useState({ y: now.getFullYear(), m: now.getMonth() })
  const [sel, setSel] = React.useState(now)
  const [tab, setTab] = React.useState<string>(() => (window.innerWidth < 900 ? "day" : "month"))
  const [editing, setEditing] = React.useState<Habit | "new" | null>(null)
  const st = monthStats(s, ym.y, ym.m)
  const isCur = ym.y === now.getFullYear() && ym.m === now.getMonth()
  const ref = React.useRef(s); ref.current = s

  const toggle = (y: number, m: number, d: number, hid: string) => update((dr) => {
    const k = mkey(y, m); dr.checks[k] ??= {}
    const a = dr.checks[k][hid] ?? [], i = a.indexOf(d)
    dr.checks[k][hid] = i >= 0 ? a.filter((x) => x !== d) : [...a, d].sort((p, q) => p - q)
  })
  const shiftMonth = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); setSel(d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? now : d) }
  const shiftDay = (n: number) => { const d = new Date(sel); d.setDate(d.getDate() + n); setSel(d); setYm({ y: d.getFullYear(), m: d.getMonth() }) }

  const coach = React.useMemo(() => makeCoach(() => ref.current, update, () => claudeUse("sample") as never), [update])
  const top = [...st.perHabit].sort((a, b) => b.pct - a.pct || b.done - a.done).slice(0, 10)
  const selCount = s.habits.filter((h) => (s.checks[mkey(sel.getFullYear(), sel.getMonth())]?.[h.id] ?? []).includes(sel.getDate())).length

  return (
    <div className="min-h-dvh pb-16">
      <Toaster position="bottom-center" />
      <header className="border-border bg-background/80 sticky top-0 z-30 border-b backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-lg"><svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5l3.2 3L13 4.5" /></svg></span>
            Habit Tracker
          </div>
          <div className="text-muted-foreground flex items-center gap-2 text-xs" role="status">
            <span className={"size-2 rounded-full " + (save === "account" || save === "local" ? "bg-(--success)" : "bg-muted-foreground/50")} />
            <span className="hidden sm:inline">{SAVE_TEXT[save]}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 pt-5">
        {s.example && (
          <div className="bg-(--wk5-soft) flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm">
            <p className="max-w-[62ch]"><b>These are example habits and ticks.</b> Tick anything to start your own tracker and the examples clear. Or sync your Google Sheet below.</p>
            <div className="flex gap-2">
              <Button onClick={() => update(() => {})}>Keep habits, clear ticks</Button>
              <Button variant="outline" onClick={() => { update((d) => { d.habits = [] }); setEditing("new") }}>Start empty</Button>
            </div>
          </div>
        )}

        {/* Row 1, as in the sheet: month, summary ring, one ring per week */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[1.15fr_1.6fr_repeat(5,1fr)]" aria-label="Month summary">
          <Card className="col-span-2 md:col-span-2 xl:col-span-1">
            <CardContent className="flex h-full flex-col justify-center gap-3">
              <div>
                <div className="text-3xl font-semibold tracking-tight">{MONTHS[ym.m]}</div>
                <div className="text-muted-foreground text-sm">{ym.y} habit tracker</div>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft /></Button>
                <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight /></Button>
                {!isCur && <Button variant="ghost" size="sm" onClick={() => { setYm({ y: now.getFullYear(), m: now.getMonth() }); setSel(now) }}>This month</Button>}
              </div>
            </CardContent>
          </Card>
          <Card className="col-span-2 md:col-span-2 xl:col-span-1">
            <CardContent className="flex h-full items-center gap-4">
              <Ring value={st.pct} color="var(--primary)" size={80} label={`Month progress ${Math.round(st.pct * 100)}%`} />
              <div className="flex flex-col gap-2">
                <div className="text-muted-foreground text-xs font-medium">Summary</div>
                <div><span className="text-2xl font-semibold tabular-nums">{st.done}</span><span className="text-muted-foreground ml-1.5 text-xs">completed</span></div>
                <div><span className="text-2xl font-semibold tabular-nums">{st.goal}</span><span className="text-muted-foreground ml-1.5 text-xs">goal</span></div>
              </div>
            </CardContent>
          </Card>
          {st.weeks.map((w) => (
            <Card key={w.week} size="sm" className={"items-center text-center" + (w.week === 5 ? " col-span-2 md:col-span-1" : "")}>
              <div className="mx-3 rounded-md py-1 text-xs font-semibold" style={{ background: weekSoft(w.week), color: weekInk(w.week), width: "calc(100% - 1.5rem)" }}>Week {w.week}</div>
              <CardContent className="flex flex-col items-center gap-1">
                <Ring value={w.pct} color={weekVar(w.week)} size={72} stroke={8} label={`Week ${w.week}: ${Math.round(w.pct * 100)}%`} />
                <span className="text-muted-foreground text-[11px]">Days {w.start} to {w.end}</span>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Row 2: the two charts */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
          <DailyChart daily={st.daily} todayDay={isCur ? now.getDate() : null} />
          <CategoryChart cats={st.cats} />
        </section>

        {/* Daily habits */}
        <Card>
          <CardHeader>
            <CardTitle>Daily habits</CardTitle>
            <CardDescription>Tick a habit on the days you do it. Select a habit's name to edit it.</CardDescription>
            <CardAction><Button onClick={() => setEditing("new")}><Plus />Add habit</Button></CardAction>
          </CardHeader>
          <CardContent>
            {s.habits.length === 0 ? (
              <Empty>
                <EmptyHeader><EmptyTitle>No habits yet</EmptyTitle><EmptyDescription>Add the habits you want to build, give each a monthly goal, then tick them off on the days you do them.</EmptyDescription></EmptyHeader>
                <EmptyContent className="flex-row justify-center gap-2">
                  <Button onClick={() => setEditing("new")}>Add your first habit</Button>
                  <Button variant="outline" onClick={() => update((d) => { d.habits = suggestedHabits() })}>Use suggested habits</Button>
                </EmptyContent>
              </Empty>
            ) : (
              <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <TabsList><TabsTrigger value="day">Day</TabsTrigger><TabsTrigger value="month">Month</TabsTrigger></TabsList>
                  {tab === "day" && (
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="icon-sm" aria-label="Previous day" onClick={() => shiftDay(-1)}><ChevronLeft /></Button>
                      <span className="min-w-36 text-center text-sm font-medium">{+sel === +now ? "Today" : DOW[sel.getDay()]}, {sel.getDate()} {MONTHS[sel.getMonth()].slice(0, 3)}</span>
                      <Button variant="outline" size="icon-sm" aria-label="Next day" onClick={() => shiftDay(1)}><ChevronRight /></Button>
                      <span className="text-muted-foreground ml-2 text-xs tabular-nums">{selCount} of {s.habits.length} done</span>
                    </div>
                  )}
                </div>
                <TabsContent value="day" className="mt-1"><DayList s={s} date={sel} onToggle={toggle} onEdit={setEditing} /></TabsContent>
                <TabsContent value="month" className="mt-2"><MonthGrid s={s} y={ym.y} m={ym.m} onToggle={toggle} onEdit={setEditing} /></TabsContent>
              </Tabs>
            )}
            {narrow && tab === "month" && s.habits.length > 0 && <p className="text-muted-foreground mt-2 text-xs">Swipe the grid sideways to see every day.</p>}
          </CardContent>
        </Card>

        <WeeklyHabits s={s} y={ym.y} m={ym.m} update={update} />

        {/* Top habits and the coach */}
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1.25fr]">
          <Card>
            <CardHeader><CardTitle>Top 10 habits</CardTitle><CardDescription>Ranked by progress toward this month's goal</CardDescription></CardHeader>
            <CardContent>
              {top.length ? (
                <ol className="flex flex-col gap-3">
                  {top.map((x, i) => (
                    <li key={x.h.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
                      <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                      <div className="min-w-0"><div className="truncate font-medium">{x.h.name}</div><Bar value={x.pct} className="mt-1.5" color={weekVar((i % 4) + 1)} /></div>
                      <span className="text-right font-semibold tabular-nums">{Math.round(x.pct * 100)}%</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="text-muted-foreground text-sm">Add habits to see your ranking.</p>}
            </CardContent>
          </Card>
          <ChatWindow
            className="h-[560px] max-w-none"
            title="Habit coach"
            greeting="Ask about your habits"
            respond={coach}
            contextLimit={50_000}
            suggestions={[
              { title: "What's left today?" },
              { title: "How am I doing this month?" },
              { title: "Which habit needs work?" },
              { title: "Show my streaks" },
            ]}
          />
        </section>

        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <SheetSync s={s} update={update} onSynced={(y, m) => { setYm({ y, m }); setSel(y === now.getFullYear() && m === now.getMonth() ? now : new Date(y, m, 1)) }} />
          <DataCard s={s} save={save} replace={replace} update={update} />
        </section>
      </main>

      <HabitDialog editing={editing} onClose={() => setEditing(null)} update={update} />
    </div>
  )
}

/* ---------- Google Sheets: sync from, and save back to ---------- */
function SheetSync({ s, update, onSynced }: { s: TrackerState; update: (fn: (d: TrackerState) => void) => void; onSynced: (y: number, m: number) => void }) {
  const [link, setLink] = React.useState(s.sheet?.url ?? "")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  React.useEffect(() => { if (s.sheet?.url) setLink(s.sheet.url) }, [s.sheet?.url])

  // Save back: what was last sent (or last read from the sheet), so only real changes are written.
  const sent = React.useRef<string | null>(null)
  const pushing = React.useRef(false)
  const [push, setPush] = React.useState<{ state: "idle" | "saving" | "saved" | "error"; msg?: string }>({ state: "idle" })
  const month = s.sheet?.month
  const writeUrl = s.sheet?.writeUrl
  const snapJson = month ? JSON.stringify(monthSnapshot(s, month)) : null

  const sync = React.useCallback(async (url: string, quiet = false) => {
    const id = sheetIdFrom(url.trim())
    if (!id) { setError("Paste the link to a Google Sheet. It starts with docs.google.com/spreadsheets."); return }
    if (pushing.current) return
    setBusy(true); setError("")
    try {
      const data = await fetchSheet(id)
      let res = { added: 0, total: 0, ticks: 0, label: "" }
      let after: TrackerState | null = null
      update((d) => {
        if (s.example) { d.habits = []; d.checks = {}; d.weekly = {} }
        d.sheet = { ...d.sheet, id, url: url.trim(), auto: d.sheet?.auto ?? true, last: new Date().toISOString(), month: mkey(data.year, data.month) }
        res = mergeSheet(d, data)
        after = d
      })
      // What the sheet now holds is not a change to send back.
      if (after) sent.current = JSON.stringify(monthSnapshot(after, mkey(data.year, data.month)))
      onSynced(data.year, data.month)
      if (!quiet) toast.success(res.total ? `Synced ${res.label}: ${res.total} habits, ${res.ticks} ticks` : `Synced ${res.label}. The sheet has no named habits yet`)
    } catch (e) { setError(sheetError(e)) }
    setBusy(false)
  }, [update, onSynced, s.example])

  // Keep in sync: read the sheet when the page opens, and every 2 minutes while it is open.
  const auto = s.sheet?.auto && s.sheet.url
  React.useEffect(() => {
    if (!auto) return
    void sync(s.sheet!.url, true)
    const t = window.setInterval(() => void sync(s.sheet!.url, true), 120_000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto])

  // Save back: when the sheet's month changes here, send it to the sheet's script a moment later.
  React.useEffect(() => {
    if (!writeUrl || !month || !snapJson || s.example) return
    if (sent.current === null) { sent.current = snapJson; return } // first look after opening: nothing changed yet
    if (snapJson === sent.current) return
    const t = window.setTimeout(async () => {
      pushing.current = true; setPush({ state: "saving" })
      try {
        const r = await scriptSave(writeUrl, JSON.parse(snapJson))
        if (!r.ok) throw new Error(r.error ?? "")
        sent.current = snapJson
        setPush({ state: "saved", msg: r.added ? `Added ${r.added} new ${r.added === 1 ? "habit" : "habits"} to the sheet` : undefined })
        update((d) => { if (d.sheet) d.sheet.lastPush = new Date().toISOString() })
      } catch (e) {
        const m = e instanceof Error ? e.message : ""
        if (m === "month-mismatch") sent.current = snapJson
        setPush({ state: "error", msg: scriptError(e, month) })
      }
      pushing.current = false
    }, 1200)
    return () => window.clearTimeout(t)
  }, [snapJson, writeUrl, month, s.example, update])

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Sheet className="size-4" />Google Sheets</CardTitle>
        <CardDescription>Load your Habit Tracker sheet here, and save your ticks back to it.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold">1. Sync from the sheet</h3>
            <p className="text-muted-foreground mt-1 text-sm">Paste your sheet's link. Its habits, categories, goals and ticks for the sheet's month load here. Share the sheet as "Anyone with the link".</p>
          </div>
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void sync(link) }}>
            <Label htmlFor="sheet-link" className="sr-only">Google Sheet link</Label>
            <Input id="sheet-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" className="h-9" />
            <Button type="submit" disabled={busy || !link.trim()} className="h-9"><RefreshCw className={busy ? "animate-spin" : ""} />{busy ? "Syncing…" : s.sheet ? "Sync now" : "Sync"}</Button>
          </form>
          {error && <p className="text-destructive text-sm" role="alert">{error}</p>}
          {s.sheet && (
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>{s.sheet.last ? `Last synced ${new Date(s.sheet.last).toLocaleString()}` : "Not synced yet"}{month ? `. The sheet shows ${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}.` : ""}</span>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" className="accent-(--primary) size-4" checked={!!s.sheet.auto} onChange={(e) => update((d) => { if (d.sheet) d.sheet.auto = e.target.checked })} />
                Keep in sync while this page is open
              </label>
            </div>
          )}
        </div>
        <SaveBack s={s} update={update} push={push} />
      </CardContent>
    </Card>
  )
}

function SaveBack({ s, update, push }: { s: TrackerState; update: (fn: (d: TrackerState) => void) => void; push: { state: string; msg?: string } }) {
  const [url, setUrl] = React.useState(s.sheet?.writeUrl ?? "")
  const [checking, setChecking] = React.useState(false)
  const [err, setErr] = React.useState("")
  const [open, setOpen] = React.useState(!s.sheet?.writeUrl)
  React.useEffect(() => { if (s.sheet?.writeUrl) setUrl(s.sheet.writeUrl) }, [s.sheet?.writeUrl])
  const connected = !!s.sheet?.writeUrl

  async function connect(e: React.FormEvent) {
    e.preventDefault(); setErr("")
    if (!s.sheet) { setErr("Sync your sheet first (step 1), then connect saving."); return }
    if (!isScriptUrl(url)) { setErr("Paste the Web app URL from Apps Script. It starts with script.google.com/macros/s/ and ends in /exec."); return }
    setChecking(true)
    try {
      const r = await scriptInfo(url)
      if (!r.ok) throw new Error(r.error ?? "")
      update((d) => { if (d.sheet) d.sheet.writeUrl = url.trim() })
      toast.success(`Connected. Ticks for ${r.month ? `${MONTHS[Number(r.month.slice(5)) - 1]} ${r.month.slice(0, 4)}` : "the sheet's month"} now save to the sheet`)
      setOpen(false)
    } catch (e2) { setErr(scriptError(e2)) }
    setChecking(false)
  }
  async function copyScript() {
    try { await navigator.clipboard.writeText(scriptCode); toast.success("Script copied") } catch { setOpen(true); toast("Select the script below and copy it") }
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">2. Save back to the sheet</h3>
        <p className="text-muted-foreground mt-1 text-sm">
          {connected ? "Connected. When you tick or untick a habit for the sheet's month, the sheet updates a second later. New habits go into the sheet's first empty row." : "Add a small script to your sheet once, and ticks you make here are written into it."}
        </p>
      </div>
      {connected && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs" role="status">
          <span className={push.state === "error" ? "text-destructive" : "text-muted-foreground"}>
            {push.state === "saving" ? "Saving to the sheet…" : push.state === "error" ? push.msg : push.state === "saved" ? (push.msg ?? "Saved to the sheet") : s.sheet?.lastPush ? `Last saved to the sheet ${new Date(s.sheet.lastPush).toLocaleString()}` : "Nothing to save yet"}
          </span>
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>{open ? "Hide setup" : "Setup"}</Button>
            <Button size="sm" variant="ghost" onClick={() => update((d) => { if (d.sheet) delete d.sheet.writeUrl })}>Disconnect</Button>
          </span>
        </div>
      )}
      {open && (
        <ol className="text-muted-foreground flex list-decimal flex-col gap-1.5 pl-5 text-sm">
          <li>Open your sheet and choose <b className="text-foreground font-medium">Extensions → Apps Script</b>.</li>
          <li>Delete what's there and paste the script. <Button size="xs" variant="outline" className="ml-1" onClick={copyScript}>Copy script</Button></li>
          <li>Choose <b className="text-foreground font-medium">Deploy → New deployment → Web app</b>. Set <i>Execute as</i> to Me and <i>Who has access</i> to Anyone, then Deploy and allow access.</li>
          <li>Copy the <b className="text-foreground font-medium">Web app URL</b> and paste it below.</li>
        </ol>
      )}
      {open && (
        <details className="text-xs">
          <summary className="text-muted-foreground cursor-pointer">Show the script</summary>
          <pre className="bg-muted mt-2 max-h-56 overflow-auto rounded-lg p-3 text-[11px] leading-relaxed select-all">{scriptCode}</pre>
        </details>
      )}
      {(open || !connected) && (
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={connect}>
          <Label htmlFor="script-url" className="sr-only">Apps Script web app URL</Label>
          <Input id="script-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" className="h-9" />
          <Button type="submit" disabled={checking || !url.trim()} className="h-9">{checking ? "Checking…" : connected ? "Update" : "Connect"}</Button>
        </form>
      )}
      {err && <p className="text-destructive text-sm" role="alert">{err}</p>}
      <p className="text-muted-foreground text-xs">Anyone who has the Web app URL can change the sheet's ticks, so keep it to yourself.</p>
    </div>
  )
}

/* ---------- Backup, restore, reset ---------- */
function DataCard({ s, save, replace, update }: { s: TrackerState; save: string; replace: (s: TrackerState) => void; update: (fn: (d: TrackerState) => void) => void }) {
  const file = React.useRef<HTMLInputElement>(null)
  const [armed, setArmed] = React.useState(false)
  async function exportBackup() {
    const body = { ...s }; delete body.example
    const txt = JSON.stringify({ app: "habit-tracker-hub", version: 2, exported: new Date().toISOString(), data: body }, null, 2)
    const name = `habit-tracker-backup-${mkey(today().getFullYear(), today().getMonth())}.json`
    const dl = (await claudeUse("downloads")) as { save(x: { filename: string; data: string }): Promise<void> } | null
    if (dl) { try { await dl.save({ filename: name, data: txt }); toast.success("Backup saved") } catch { toast("Backup not saved") } return }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = name; document.body.append(a); a.click(); a.remove(); toast.success("Backup downloaded")
  }
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Your data</CardTitle>
        <CardDescription>{save === "account" ? "Saved to your account, so it's there on any device you sign in on." : "Saved automatically in this browser. Export a backup to move it to another device."}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={exportBackup}>Export backup</Button>
        <Button variant="outline" onClick={() => file.current?.click()}>Import backup</Button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f) return
          f.text().then((t) => { const j = JSON.parse(t); const d = j.data ?? j; if (!isValid(d)) throw 0; replace(d); toast.success("Backup imported") }).catch(() => toast.error("That file isn't a Habit Tracker backup"))
        }} />
        <Button variant="destructive" onClick={() => {
          if (!armed) { setArmed(true); window.setTimeout(() => setArmed(false), 4000); return }
          setArmed(false); update((d) => { d.habits = []; d.checks = {}; d.weekly = {} }); toast("Everything erased")
        }}>{armed ? "Select again to erase everything" : "Reset everything"}</Button>
      </CardContent>
    </Card>
  )
}

/* ---------- Add / edit habit ---------- */
function HabitDialog({ editing, onClose, update }: { editing: Habit | "new" | null; onClose: () => void; update: (fn: (d: TrackerState) => void) => void }) {
  const h = editing && editing !== "new" ? editing : null
  const [name, setName] = React.useState(""), [cat, setCat] = React.useState("Health"), [goal, setGoal] = React.useState("25"), [err, setErr] = React.useState(false), [armed, setArmed] = React.useState(false)
  React.useEffect(() => { if (editing) { setName(h?.name ?? ""); setCat(h?.cat ?? "Health"); setGoal(String(h?.goal ?? 25)); setErr(false); setArmed(false) } }, [editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const cats = h && !CATEGORIES.includes(h.cat as never) ? [...CATEGORIES, h.cat] : [...CATEGORIES]
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim(); if (!n) { setErr(true); return }
    const g = Math.max(1, Math.min(31, parseInt(goal, 10) || 25))
    update((d) => { if (h) { const x = d.habits.find((z) => z.id === h.id); if (x) { x.name = n; x.cat = cat; x.goal = g } } else d.habits.push({ id: uid(), name: n.slice(0, 60), cat, goal: g }) })
    toast.success(h ? "Saved changes" : `Added ${n}`); onClose()
  }
  return (
    <Dialog open={!!editing} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <DialogHeader><DialogTitle>{h ? "Edit habit" : "Add habit"}</DialogTitle><DialogDescription>Set how many days a month you aim to do it.</DialogDescription></DialogHeader>
          <div className="flex flex-col gap-2"><Label htmlFor="habit-name">Habit</Label><Input id="habit-name" autoFocus maxLength={60} value={name} onChange={(e) => { setName(e.target.value); setErr(false) }} placeholder="Read 10 pages" aria-invalid={err} />{err && <span className="text-destructive text-xs">Give the habit a name.</span>}</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2"><Label htmlFor="habit-cat">Category</Label><NativeSelect id="habit-cat" className="w-full" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}</NativeSelect></div>
            <div className="flex flex-col gap-2"><Label htmlFor="habit-goal">Monthly goal (days)</Label><Input id="habit-goal" type="number" min={1} max={31} inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value)} /></div>
          </div>
          <DialogFooter className="sm:justify-between">
            {h ? <Button type="button" variant="destructive" onClick={() => {
              if (!armed) { setArmed(true); return }
              update((d) => { d.habits = d.habits.filter((z) => z.id !== h.id); Object.values(d.checks).forEach((mo) => { delete mo[h.id] }) }); toast("Habit deleted"); onClose()
            }}>{armed ? "Select again to delete" : "Delete habit"}</Button> : <span />}
            <div className="flex gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">{h ? "Save changes" : "Add habit"}</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
