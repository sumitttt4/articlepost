import { CATEGORIES, MONTHS, daysIn, mkey, uid, type TrackerState } from "./tracker"

/** Pull the spreadsheet id out of any Google Sheets link. */
export function sheetIdFrom(link: string) {
  const m = link.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/) ?? link.match(/^([a-zA-Z0-9-_]{30,})$/)
  return m ? m[1] : null
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = "", q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false }
      else cell += c
    } else if (c === '"') q = true
    else if (c === ",") { row.push(cell); cell = "" }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = "" }
    else if (c !== "\r") cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

export type SheetData = { year: number; month: number; habits: { name: string; cat: string; goal: number; days: number[] }[] }

const isBool = (v?: string) => v === "TRUE" || v === "FALSE"
const clean = (s: string) => s.replace(/[^\p{L}\p{N}' &\-/]+/gu, " ").replace(/\s+/g, " ").trim()
function category(raw: string) {
  const c = clean(raw)
  if (!c) return "Other"
  return CATEGORIES.find((k) => k.toLowerCase() === c.toLowerCase()) ?? c.slice(0, 24)
}

/** Read a habit tracker grid out of the sheet's CSV: works for both tracker layouts. */
export function readTracker(rows: string[][]): SheetData {
  // Day numbers: a row with 1, 2, 3 ... 28 in neighbouring columns, with tick boxes underneath.
  // (Both tracker sheets also keep hidden helper rows of day numbers; those have no tick boxes below them.)
  let dayRow = -1, dayCol = -1, nDays = 0
  for (let r = 0; r < rows.length && dayRow < 0; r++) {
    const row = rows[r]
    for (let c = 0; c < row.length - 27; c++) {
      let ok = true
      for (let k = 0; k < 28 && ok; k++) if (!/^\s*\d{1,2}\s*$/.test(row[c + k] ?? "") || parseInt(row[c + k], 10) !== k + 1) ok = false
      if (!ok) continue
      const ticksBelow = [1, 2, 3].some((d) => isBool(rows[r + d]?.[c]))
      if (!ticksBelow) continue
      dayRow = r; dayCol = c; nDays = 28
      while (parseInt(row[c + nDays], 10) === nDays + 1) nDays++
      break
    }
  }
  // Fallback: the first row of tick boxes starts at day 1.
  if (dayRow < 0) {
    for (let r = 0; r < rows.length && dayRow < 0; r++) {
      const c = rows[r].findIndex(isBool)
      if (c >= 0 && rows[r].slice(c, c + 28).every(isBool)) { dayRow = r - 1; dayCol = c; nDays = rows[r].slice(c).filter(isBool).length }
    }
  }
  if (dayCol < 0) throw new Error("no-grid")

  // Column headers above the grid: Category and Goal, when the sheet has them.
  let catCol = -1, goalCol = -1
  for (let r = Math.max(0, dayRow - 3); r <= dayRow; r++) rows[r]?.forEach((v, c) => {
    const t = v.toLowerCase().trim()
    if (t === "category") catCol = c
    if ((t === "goal" || t === "month goal" || t === "monthly goal") && (c < dayCol || c >= dayCol + 31)) goalCol = c
  })

  // Month and year: a month name near the top, and a four-digit year if there is one.
  let month = -1, year = new Date().getFullYear()
  for (const row of rows.slice(0, Math.max(dayRow, 12))) for (const v of row) {
    const t = v.trim()
    const mi = MONTHS.findIndex((m) => m.toLowerCase() === t.toLowerCase())
    if (mi >= 0 && month < 0) month = mi
    const d = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (d && month < 0) { month = +d[1] - 1; year = +d[3] }
    if (/^(19|20)\d\d(\.0)?$/.test(t)) year = parseInt(t, 10)
  }
  if (month < 0) month = new Date().getMonth()
  nDays = Math.min(nDays || daysIn(year, month), daysIn(year, month))

  const habits: SheetData["habits"] = []
  for (let r = dayRow + 1; r < rows.length; r++) {
    const row = rows[r]
    if (row.some((v) => /daily completed|weekly habits/i.test(v))) break
    // The grid ends at the first row without tick boxes (sections below it are separate tables).
    if (!row.slice(dayCol, dayCol + nDays).some(isBool)) { if (r > dayRow + 2) break; continue }
    const left = row.slice(0, dayCol)
    const name = (catCol >= 0 ? left.slice(0, catCol) : left).map((v) => v.trim()).find((v) => /\p{L}/u.test(v) && !v.includes("%") && !isBool(v))
    if (!name) continue
    const days: number[] = []
    for (let k = 0; k < nDays; k++) if (row[dayCol + k] === "TRUE") days.push(k + 1)
    const g = goalCol >= 0 ? parseInt(row[goalCol], 10) : NaN
    habits.push({ name: name.slice(0, 60), cat: catCol >= 0 ? category(row[catCol] ?? "") : "Other", goal: g > 0 ? Math.min(31, g) : Math.min(25, nDays), days })
  }
  return { year, month, habits }
}

export async function fetchSheet(id: string): Promise<SheetData> {
  let res: Response
  try { res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv`, { credentials: "omit" }) }
  catch { throw new Error("blocked") }
  if (!res.ok) throw new Error(res.status === 404 ? "not-found" : "private")
  const text = await res.text()
  if (/^\s*<!doctype html|<html/i.test(text.slice(0, 200))) throw new Error("private")
  return readTracker(parseCsv(text))
}

/** Copy the sheet's month into the tracker. Habits are matched by name; that month's ticks come from the sheet. */
export function mergeSheet(s: TrackerState, d: SheetData) {
  const k = mkey(d.year, d.month)
  s.checks[k] ??= {}
  if (s.sheet) s.sheet.month = k
  let added = 0
  for (const h of d.habits) {
    let mine = s.habits.find((x) => x.name.trim().toLowerCase() === h.name.trim().toLowerCase())
    if (!mine) { mine = { id: uid(), name: h.name, cat: h.cat, goal: h.goal }; s.habits.push(mine); added++ }
    else { mine.goal = h.goal; if (h.cat !== "Other") mine.cat = h.cat }
    s.checks[k][mine.id] = h.days
  }
  return { added, total: d.habits.length, ticks: d.habits.reduce((a, h) => a + h.days.length, 0), label: `${MONTHS[d.month]} ${d.year}` }
}

export function sheetError(e: unknown) {
  const m = e instanceof Error ? e.message : ""
  if (m === "no-grid") return "That sheet doesn't look like a habit tracker. Use one of the two Habit Tracker sheets or a copy of them."
  if (m === "not-found") return "No sheet found at that link. Check the link and try again."
  if (m === "private") return "That sheet is private. In Google Sheets, choose Share, then General access: Anyone with the link."
  return "The site couldn't reach Google Sheets from here. Open the site from its own address and try again."
}

/* ---------- Saving back to the sheet, through the Apps Script web app pasted into it ---------- */
export const isScriptUrl = (u: string) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec\/?$/.test(u.trim())

export type MonthSnapshot = { month: string; habits: { name: string; cat: string; goal: number; days: number[] }[] }
export function monthSnapshot(s: TrackerState, month: string): MonthSnapshot {
  return { month, habits: s.habits.map((h) => ({ name: h.name, cat: h.cat, goal: h.goal, days: s.checks[month]?.[h.id] ?? [] })) }
}

async function callScript(url: string, body: unknown) {
  let res: Response
  // Plain text body: a "simple" request, so the browser sends it without a preflight Apps Script can't answer.
  try { res = await fetch(url.trim(), { method: "POST", body: JSON.stringify(body), redirect: "follow", credentials: "omit" }) }
  catch { throw new Error("blocked") }
  const text = await res.text()
  let j: { ok: boolean; error?: string; month?: string; written?: number; added?: number; habits?: string[]; skipped?: string[] }
  try { j = JSON.parse(text) } catch { throw new Error(/sign in|accounts\.google/i.test(text) ? "script-access" : "script-bad") }
  return j
}
export const scriptInfo = (url: string) => callScript(url, { action: "info" })
export const scriptSave = (url: string, snap: MonthSnapshot) => callScript(url, { action: "saveMonth", ...snap })

export function scriptError(e: unknown, month?: string) {
  const m = e instanceof Error ? e.message : typeof e === "string" ? e : ""
  if (m === "month-mismatch") return `The sheet is showing ${month ? labelOf(month) : "another month"}. Only that month is saved back. Change the month in the sheet to save other months.`
  if (m === "no-grid") return "The script couldn't find the daily habits grid on the sheet's first tab."
  if (m === "script-access") return "Google asked for a sign-in. Redeploy the script with Who has access: Anyone."
  if (m === "script-bad") return "That link didn't answer like the Habit Tracker script. Check you copied the Web app URL that ends in /exec."
  if (m === "blocked") return "The site couldn't reach Google from here. Open the site from its own address and try again."
  return "Saving to the sheet failed. Try again in a moment."
}
function labelOf(month: string) { const [y, mo] = month.split("-").map(Number); return `${MONTHS[mo - 1]} ${y}` }
