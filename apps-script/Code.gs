/**
 * Habit Tracker Hub: save ticks from the website back into this Google Sheet.
 *
 * Setup (once):
 *   1. In this Google Sheet: Extensions > Apps Script. Delete what is there and paste this file.
 *   2. Deploy > New deployment > Select type: Web app.
 *      Execute as: Me.  Who has access: Anyone.  Then Deploy and allow access.
 *   3. Copy the Web app URL (ends in /exec) into "Save back to Google Sheets" on the website.
 *
 * The website sends the whole month for each habit; this script ticks or unticks the boxes in the
 * daily habits grid, and adds a habit to the first empty row when the sheet doesn't have it yet.
 * Only the month shown in the sheet is written.
 */

function doGet() {
  return json_(handle_({ action: "info" }));
}

function doPost(e) {
  var req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return json_({ ok: false, error: "bad-request" }); }
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try { return json_(handle_(req)); } finally { lock.releaseLock(); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var g = findGrid_(sh);
  if (!g) return { ok: false, error: "no-grid" };
  var month = g.year + "-" + ("0" + (g.month + 1)).slice(-2);
  var names = g.rows.filter(function (r) { return r.name; }).map(function (r) { return r.name; });
  if (req.action === "info") return { ok: true, month: month, habits: names, sheet: sh.getName() };
  if (req.action !== "saveMonth") return { ok: false, error: "unknown-action" };
  if (req.month !== month) return { ok: false, error: "month-mismatch", month: month };

  var written = 0, added = 0, skipped = [];
  (req.habits || []).forEach(function (h) {
    var name = String(h.name || "").trim();
    if (!name) return;
    var row = null;
    for (var i = 0; i < g.rows.length; i++) if (g.rows[i].name && g.rows[i].name.toLowerCase() === name.toLowerCase()) { row = g.rows[i]; break; }
    if (!row) {
      for (var j = 0; j < g.rows.length; j++) if (!g.rows[j].name && !g.rows[j].ticked) { row = g.rows[j]; break; }
      if (!row) { skipped.push(name); return; }
      sh.getRange(row.r, g.nameCol).setValue(name);
      row.name = name;
      if (g.catCol && h.cat) setCategory_(sh.getRange(row.r, g.catCol), h.cat);
      if (g.goalCol && h.goal) sh.getRange(row.r, g.goalCol).setValue(Number(h.goal));
      added++;
    } else if (g.goalCol && h.goal) {
      var gc = sh.getRange(row.r, g.goalCol);
      if (Number(gc.getValue()) !== Number(h.goal)) gc.setValue(Number(h.goal));
    }
    var days = {};
    (h.days || []).forEach(function (d) { days[d] = true; });
    var vals = [];
    for (var k = 1; k <= g.nDays; k++) vals.push(!!days[k]);
    sh.getRange(row.r, g.dayCol, 1, g.nDays).setValues([vals]);
    written++;
  });
  return { ok: true, month: month, written: written, added: added, skipped: skipped };
}

/** Pick the dropdown option that matches the category (the sheet's options may carry emoji). */
function setCategory_(cell, cat) {
  var want = String(cat).toLowerCase();
  var rule = cell.getDataValidation();
  if (rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) {
    var opts = rule.getCriteriaValues()[0] || [];
    for (var i = 0; i < opts.length; i++) if (String(opts[i]).toLowerCase().indexOf(want) === 0) { cell.setValue(opts[i]); return; }
    return;
  }
  try { cell.setValue(cat); } catch (e) { /* the sheet refuses values outside its list */ }
}

/** Find the daily habits grid: a row of day numbers 1..28+ with tick boxes underneath. Columns are 1-based. */
function findGrid_(sh) {
  var range = sh.getDataRange();
  var disp = range.getDisplayValues();
  var raw = range.getValues();
  var isBool = function (v) { return v === "TRUE" || v === "FALSE"; };
  var dayRow = -1, dayCol = -1, nDays = 0;
  for (var r = 0; r < disp.length && dayRow < 0; r++) {
    var row = disp[r];
    for (var c = 0; c + 27 < row.length; c++) {
      var ok = true;
      for (var k = 0; k < 28 && ok; k++) if (!/^\s*\d{1,2}\s*$/.test(row[c + k]) || parseInt(row[c + k], 10) !== k + 1) ok = false;
      if (!ok) continue;
      if (![1, 2, 3].some(function (d) { return disp[r + d] && isBool(disp[r + d][c]); })) continue;
      dayRow = r; dayCol = c; nDays = 28;
      while (parseInt(row[c + nDays], 10) === nDays + 1) nDays++;
      break;
    }
  }
  if (dayRow < 0) return null;

  // Month and year: a date near the top (the sheet's month cell), else a month name and a year.
  var year = new Date().getFullYear(), month = -1;
  var MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  for (var r2 = 0; r2 < Math.min(dayRow, 15) && month < 0; r2++) for (var c2 = 0; c2 < raw[r2].length; c2++) {
    var v = raw[r2][c2];
    if (v instanceof Date && month < 0) { month = v.getMonth(); year = v.getFullYear(); }
  }
  if (month < 0) for (var r3 = 0; r3 < Math.min(dayRow, 15); r3++) for (var c3 = 0; c3 < disp[r3].length; c3++) {
    var t = String(disp[r3][c3]).trim().toLowerCase();
    if (MONTHS.indexOf(t) >= 0 && month < 0) month = MONTHS.indexOf(t);
    if (/^(19|20)\d\d$/.test(t)) year = parseInt(t, 10);
  }
  if (month < 0) month = new Date().getMonth();
  nDays = Math.min(nDays, new Date(year, month + 1, 0).getDate());

  // Header columns: Habits, Category and Goal.
  var nameCol = -1, catCol = -1, goalCol = -1;
  for (var r4 = Math.max(0, dayRow - 3); r4 <= dayRow; r4++) disp[r4].forEach(function (v, c) {
    var t = String(v).trim().toLowerCase();
    if ((t === "habits" || t === "habit") && c < dayCol) nameCol = c;
    if (t === "category" && c < dayCol) catCol = c;
    if ((t === "goal" || t === "month goal" || t === "monthly goal") && (c < dayCol || c >= dayCol + 31)) goalCol = c;
  });

  // Habit rows: every row of tick boxes under the day numbers, until the grid ends.
  var rows = [];
  for (var r5 = dayRow + 1; r5 < disp.length; r5++) {
    var has = disp[r5].slice(dayCol, dayCol + nDays).some(isBool);
    if (!has) { if (rows.length) break; continue; }
    rows.push({ r: r5, cells: disp[r5] });
  }
  // No "Habits" header: the name column is just right of a 1, 2, 3 ... numbering column.
  if (nameCol < 0) {
    for (var c5 = 0; c5 < dayCol && nameCol < 0; c5++) if (rows.length > 2 && rows.slice(0, 3).every(function (x, i) { return parseInt(x.cells[c5], 10) === i + 1; })) nameCol = c5 + 1;
  }
  if (nameCol < 0) return null;

  return {
    year: year, month: month, nDays: nDays,
    dayCol: dayCol + 1, nameCol: nameCol + 1, catCol: catCol >= 0 ? catCol + 1 : 0, goalCol: goalCol >= 0 ? goalCol + 1 : 0,
    rows: rows.map(function (x) {
      return { r: x.r + 1, name: String(x.cells[nameCol] || "").trim(), ticked: x.cells.slice(dayCol, dayCol + nDays).indexOf("TRUE") >= 0 };
    })
  };
}
