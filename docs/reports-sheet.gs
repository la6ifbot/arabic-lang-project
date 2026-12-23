/**
 * Durar: the reports people send about cards, in this Google Sheet.
 * Paste all of this into Extensions → Apps Script (steps: docs/OPERATIONS.md, "The Google Sheet of reports").
 * The "Durar" menu then gets the new reports, or does it every hour by itself.
 *
 * @OnlyCurrentDoc
 */
const API = 'https://durar.space/api/report';
const COLUMNS = ['When', 'Word', 'What is wrong', 'Note', 'Card', 'App language', 'From', 'Fixed'];
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Durar')
    .addItem('1. Show my key', 'showKey')
    .addItem('2. Get new reports', 'getReports')
    .addItem('3. Do it every hour', 'everyHour')
    .addToUi();
}

/** Makes the key the first time, and shows it: the same one goes into Vercel as REPORTS_SHEET_KEY. */
function showKey() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('KEY');
  if (!key) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('KEY', key);
  }
  const html = HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">Copy this into Vercel as <b>REPORTS_SHEET_KEY</b>. Don’t share it with anyone.</p>' +
      '<input readonly onclick="this.select()" style="width:100%;font-family:monospace" value="' + key + '">',
  );
  SpreadsheetApp.getUi().showModalDialog(html.setWidth(560).setHeight(120), 'Your key');
}

/** Adds the reports this sheet hasn't had yet. A row you delete doesn't come back. */
function getReports() {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('KEY');
  if (!key) throw new Error('First choose Durar → 1. Show my key, and put it into Vercel.');
  // The hourly run and the menu never write at the same time.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = reportsSheet();
    let added = 0;
    for (let more = true; more; ) {
      const res = UrlFetchApp.fetch(API + '?after=' + (props.getProperty('LAST_ID') || '0'), {
        headers: { Authorization: 'Bearer ' + key },
        muteHttpExceptions: true,
      });
      const code = res.getResponseCode();
      if (code === 401) throw new Error('durar.space didn’t accept the key: REPORTS_SHEET_KEY in Vercel must be the same as this sheet’s key.');
      if (code === 404) throw new Error('durar.space has no key yet: add REPORTS_SHEET_KEY in Vercel, then redeploy.');
      if (code !== 200) throw new Error('durar.space answered ' + code + '. Try again later.');
      const answer = JSON.parse(res.getContentText());
      const reports = answer.reports;
      if (!reports.length) break;
      const first = sheet.getLastRow() + 1;
      sheet.getRange(first, 1, reports.length, COLUMNS.length).setValues(reports.map(toRow));
      sheet.getRange(first, COLUMNS.length, reports.length, 1).insertCheckboxes();
      SpreadsheetApp.flush();
      props.setProperty('LAST_ID', String(reports[reports.length - 1].id));
      added += reports.length;
      more = answer.more;
    }
    dropOld(sheet);
    SpreadsheetApp.getActive().toast(added ? added + ' new' : 'Nothing new', 'Durar');
    return added;
  } finally {
    lock.releaseLock();
  }
}

/** Checks for new reports every hour, also while the sheet is closed. */
function everyHour() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'getReports') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('getReports').timeBased().everyHours(1).create();
  getReports();
}

function reportsSheet() {
  const book = SpreadsheetApp.getActive();
  let sheet = book.getSheetByName('Reports');
  if (!sheet) sheet = book.insertSheet('Reports', 0);
  if (!sheet.getLastRow()) {
    sheet.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** The leading ' keeps text as text: what people type is never run as a formula or turned into a date. */
const asText = (s) => (s ? "'" + s : '');

function toRow(r) {
  return [
    new Date(r.createdAt),
    asText(r.word),
    asText(r.kind),
    asText(r.note),
    r.url,
    r.lang === 'ar' ? 'Arabic' : 'English',
    r.source === 'app' ? 'iPhone app' : 'Website',
    false,
  ];
}

/** Reports are kept a year (durar.space/privacy), here too. */
function dropOld(sheet) {
  const rows = sheet.getLastRow() - 1;
  if (rows < 1) return;
  const when = sheet.getRange(2, 1, rows, 1).getValues();
  for (let i = rows - 1; i >= 0; i--) {
    if (when[i][0] instanceof Date && Date.now() - when[i][0].getTime() > YEAR_MS) sheet.deleteRow(i + 2);
  }
}
