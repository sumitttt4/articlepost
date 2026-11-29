import type { ChatMessage } from "@/components/ui/chat-window"
import { DOW, MONTHS, isDone, monthStats, streak, today, uid, type Habit, type TrackerState } from "./tracker"

type Update = (fn: (draft: TrackerState) => void) => void
type Sampler = ((input: { role: "user" | "assistant"; content: string }[], opts?: { modelTier?: string }) => Promise<{ text: string }>) | null

const pct = (x: number) => `${Math.round(x * 100)}%`
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1)

const STOP = new Set(["did","done","do","my","the","of","to","for","at","and","a","an","i","im","i'm","mark","tick","check","finished","completed","complete","today","just","it","as","with","in","on","please","habit","minutes","min","mins"])
function findHabit(habits: Habit[], text: string) {
  const t = words(text).filter((w) => !STOP.has(w))
  let best: Habit | null = null, score = 0
  for (const h of habits) {
    const hw = words(h.name).filter((w) => !STOP.has(w))
    const hits = hw.filter((w) => t.some((x) => x === w || (x.length > 3 && w.length > 3 && (w.startsWith(x) || x.startsWith(w))))).length
    const sc = hits + hits / Math.max(1, hw.length)
    if (sc > score) { score = sc; best = h }
  }
  return score > 0 ? best : null
}

function summary(s: TrackerState) {
  const t = today(), m = monthStats(s, t.getFullYear(), t.getMonth())
  const week = m.weeks[Math.floor((t.getDate() - 1) / 7)]
  const left = s.habits.filter((h) => !isDone(s, t, h.id))
  return { t, m, week, left }
}

const HELP = [
  "I can look at your tracker and keep it up to date. Try:",
  "",
  "• What's left today?",
  "• I did my workout, or mark water done",
  "• How am I doing this month?",
  "• Which habit needs work?",
  "• Show my streaks",
  "• Add habit stretch for 10 minutes",
].join("\n")

/** A coach that answers from the tracker's own numbers, and can tick or add habits. */
export function makeCoach(get: () => TrackerState, update: Update, getSampler: () => Promise<Sampler>) {
  return async (messages: ChatMessage[]): Promise<string> => {
    const text = messages[messages.length - 1]?.content.trim() ?? ""
    const q = text.toLowerCase()
    const s = get()
    const { t, m, week, left } = summary(s)
    const n = s.habits.length

    if (!n && !/add/.test(q)) return "You don't have any habits yet. Say add habit and a name, for example add habit read 10 pages, or use the Add habit button."

    // Add a habit
    const add = text.match(/^\s*(?:please\s+)?(?:add|create|new)\s+(?:a\s+)?(?:habit|daily habit)?\s*[:\-]?\s*(.+)$/i)
    if (add && add[1].trim().length > 1) {
      const name = add[1].trim().replace(/[.!]+$/, "").slice(0, 60)
      const cap = name.charAt(0).toUpperCase() + name.slice(1)
      update((d) => { d.habits.push({ id: uid(), name: cap, cat: "Other", goal: 25 }) })
      return `Added ${cap} with a goal of 25 days this month. You can change its category and goal by selecting its name in the tracker.`
    }

    // Undo a tick
    if (/\b(undo|untick|uncheck|didn'?t|did not|not done|remove tick)\b/.test(q)) {
      const h = findHabit(s.habits, text)
      if (!h) return "Which habit should I untick? Say its name, for example untick water."
      if (!isDone(s, t, h.id)) return `${h.name} isn't ticked for today, so there's nothing to undo.`
      update((d) => { const k = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`; d.checks[k][h.id] = (d.checks[k][h.id] ?? []).filter((x) => x !== t.getDate()) })
      return `Unticked ${h.name} for today.`
    }

    // Tick a habit
    if (/\b(did|done|finished|completed|complete|mark|tick|check)\b/.test(q) && !/\bhow\b|\?$/.test(q)) {
      const h = findHabit(s.habits, text)
      if (!h) return `I couldn't tell which habit you mean. Your habits are: ${s.habits.map((x) => `${x.name}`).join(", ")}.`
      if (isDone(s, t, h.id)) return `${h.name} is already ticked for today.`
      update((d) => { const k = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`; d.checks[k] ??= {}; const a = [...(d.checks[k][h.id] ?? []), t.getDate()].sort((x, y) => x - y); d.checks[k][h.id] = a })
      const after = left.length - 1
      return `Ticked ${h.name} for today. ${after === 0 ? "That's every habit done today. Great work." : `${after} left today.`}`
    }

    if (/\b(left|remaining|todo|to do|today)\b/.test(q)) {
      if (!left.length) return `Everything is done for today, ${DOW[t.getDay()]} ${t.getDate()} ${MONTHS[t.getMonth()]}. Nice work.`
      return `Still to do today (${n - left.length} of ${n} done):\n\n${left.map((h) => `• ${h.name}`).join("\n")}`
    }

    if (/streak/.test(q)) {
      const st = s.habits.map((h) => ({ h, n: streak(s, h.id, t) })).sort((a, b) => b.n - a.n)
      const on = st.filter((x) => x.n > 0)
      if (!on.length) return "No streaks running yet. Tick a habit today to start one."
      return `Your current streaks:\n\n${on.slice(0, 6).map((x) => `• ${x.h.name}: ${x.n} ${x.n === 1 ? "day" : "days"}`).join("\n")}`
    }

    if (/(need|needs) work|weak|worst|struggl|behind|lowest|improve|tip|advice|motivat/.test(q)) {
      const low = [...m.perHabit].sort((a, b) => a.pct - b.pct)[0]
      const dayOfMonth = t.getDate(), expected = Math.round((low.goal * dayOfMonth) / m.days)
      return `${low.h.name} needs the most attention: ${low.done} of ${low.goal} days so far (${pct(low.pct)}). To be on pace you'd be at about ${expected} by now.\n\nOne idea: tie it to something you already do every day, and do the smallest version on busy days. A short version still counts as a tick.`
    }

    if (/\b(best|top|strongest)\b/.test(q)) {
      const top = [...m.perHabit].sort((a, b) => b.pct - a.pct).slice(0, 3)
      return `Your strongest habits this month:\n\n${top.map((x) => `• ${x.h.name}: ${x.done} of ${x.goal} days (${pct(x.pct)})`).join("\n")}`
    }

    if (/how|doing|progress|summary|month|week|stats|overview/.test(q)) {
      return [
        `${MONTHS[t.getMonth()]} so far: ${m.done} of ${m.goal} goal days completed (${pct(m.pct)}).`,
        week ? `This week (days ${week.start} to ${week.end}): ${pct(week.pct)} of habits done.` : "",
        `Today: ${n - left.length} of ${n} done${left.length ? `. Still to do: ${left.slice(0, 4).map((h) => h.name).join(", ")}${left.length > 4 ? "…" : ""}` : "."}`,
      ].filter(Boolean).join("\n\n")
    }

    if (/^(hi|hello|hey|help|what can you do)\b/.test(q)) return HELP

    // Anything else: ask Claude when this page can, with the tracker's numbers as context.
    const sampler = await getSampler()
    if (sampler) {
      const ctx = {
        date: t.toDateString(),
        month: `${MONTHS[t.getMonth()]} ${t.getFullYear()}`,
        monthCompleted: m.done, monthGoal: m.goal,
        habits: m.perHabit.map((x) => ({ name: x.h.name, category: x.h.cat, done: x.done, goal: x.goal, doneToday: isDone(s, t, x.h.id), streak: streak(s, x.h.id, t) })),
      }
      const convo = messages.slice(-8).map((x) => ({ role: x.role, content: x.content }))
      convo[convo.length - 1] = { role: "user", content: `You are a friendly, concise habit coach inside a habit tracker. Use the tracker data below. Answer in under 120 words, in plain text with no markdown symbols (use • for lists).\n\nTracker data: ${JSON.stringify(ctx)}\n\nQuestion: ${text}` }
      try { return (await sampler(convo, { modelTier: "quick" })).text } catch { /* fall through */ }
    }
    return HELP
  }
}
