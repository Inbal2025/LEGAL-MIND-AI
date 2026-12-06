/**
 * Word ו-Excel לסוכנים של Google (Workspace Studio custom steps).
 * Real Word (.docx) and Excel (.xlsx) files, written directly by the steps, plus an automatic background copy:
 * every new Google Doc or Sheet becomes a designed Word or Excel file in its folder; the Google original moves to a work folder.
 * Everything stays in the office account.
 *
 * Steps:
 *   יצירת קובץ Word            - a new, designed, right-to-left .docx
 *   הוספה לקובץ Word קיים      - adds text at the end of an existing .docx, keeping the office's formatting
 *   יצירת קובץ Excel           - a new, designed, right-to-left .xlsx (first line = column names)
 *   הוספת שורות לקובץ Excel קיים - adds rows after the last row, matching columns by their names
 *
 * Text the agent passes in is understood in any common shape:
 *   "## heading", "- bullet", "**bold**", table lines with ";" or "|" or tabs, "column name: value" lines.
 */

var MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
var MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
var MIME_GDOC = 'application/vnd.google-apps.document';
var MIME_GSHEET = 'application/vnd.google-apps.spreadsheet';

var STYLE = {
  font: 'David',
  navy: '1F3864',
  gray: '595959',
  tableHeader: 'DCE6F1',
  tableBand: 'F7F9FC',
  tableBorder: 'A6A6A6',
  xlHeader: '1F3864',
  xlBand: 'F2F6FC',
  xlBorder: 'BFBFBF',
  xlFont: 'Arial'
};

/* ======================= installation check: FIRST function, so "הפעלה" runs it ======================= */

/**
 * בדיקת התקנה (installCheck): לוחצים "הפעלה" (Run).
 * נוצרת ב-Drive תיקייה בשם "בדיקת התקנה - Word ו-Excel לסוכנים", ובה קובץ Word וקובץ Excel לדוגמה.
 * הכלי גם מוסיף לכל אחד מהם תוכן, וקורא אותו בחזרה כדי לוודא שהכול נשמר.
 * כשכתוב ביומן הביצוע "ההתקנה עברה בהצלחה" - הכלי מותקן ועובד.
 */
function installCheck() {
  try {
    var name = 'בדיקת התקנה - Word ו-Excel לסוכנים';
    var it = DriveApp.getFoldersByName(name);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(name);
    var today = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd.MM.yyyy');

    var w = runStep_(doNewWord_, {
      content: [
        'דוח בדיקה - דוגמה',
        '## מה בודקים:',
        '- שהקובץ נוצר כקובץ Word אמיתי.',
        '- שהטקסט כתוב מימין לשמאל, וגם מונח באנגלית כמו Draft v2 נשאר במקומו.',
        '## טבלה לדוגמה:',
        'נושא; תוצאה; הערה',
        'קובץ Word; נוצר; הקובץ שאתם קוראים עכשיו',
        'קובץ Excel; נוצר; נמצא באותה תיקייה'
      ].join('\n'),
      fileName: 'בדיקת Word - דוגמה', folder: folder.getId()
    });
    runStep_(doAppendWord_, { fileLink: w, content: 'שורה שנוספה בבדיקת ההתקנה, בתאריך ' + today + '.' });

    var x = runStep_(doNewExcel_, {
      rows: 'תאריך; נושא; הערה\n' + today + '; קובץ חדש; השורה הראשונה',
      fileName: 'בדיקת Excel - דוגמה', folder: folder.getId()
    });
    runStep_(doAppendExcel_, { fileLink: x, rows: 'נושא: בדיקת התקנה\nהערה: השורה הזו נוספה בסוף הטבלה\nתאריך: ' + today });

    // read back what was written
    var docText = pkgFromBlob_(download_(fileId_(w))).text('word/document.xml');
    var xl = pkgFromBlob_(download_(fileId_(x)));
    var rowsNow = xlsxRowCount_(xl);
    if (docText.indexOf('שורה שנוספה בבדיקת ההתקנה') < 0 || rowsNow !== 3) {
      throw new Error('הקבצים נוצרו, אבל התוכן שנוסף לא נמצא בהם.');
    }
    console.log('ההתקנה עברה בהצלחה. הקבצים נמצאים בתיקייה: ' + folder.getUrl());
    startAutoConvert();
  } catch (err) {
    console.log('ההתקנה לא הושלמה: ' + (err && err.message ? err.message : err) +
                ' כדאי לבדוק שאישרתם את כל ההרשאות (Select all), ולהריץ שוב.');
  }
}

function runStep_(fn, inputs) {
  var res = fn(fakeEvent_(inputs));
  return res && res.__link ? res.__link : lastLink_;
}

/* ======================= automatic Word / Excel copies (background) ======================= */

/**
 * יצירה אוטומטית של קובצי Word ו-Excel: מופעלת לבד בסוף בדיקת ההתקנה.
 * מאותו רגע, כל דקה: כל מסמך Google וכל טבלת Google חדשים שנוצרו ב-Drive (למשל על ידי סוכן ב-Workspace Studio)
 * הופכים, באותה תיקייה, לקובץ Word או Excel אמיתי, מעוצב ומימין לשמאל.
 * המקור של Google עובר לתיקיית העבודה WORK_FOLDER_NAME, כך שבתיקייה נשאר רק קובץ ה-Word או ה-Excel.
 * הסוכנים ממשיכים לכתוב למקור (Google מוצאת אותו לפי המזהה, לא לפי התיקייה), וקובץ ה-Word או ה-Excel מתעדכן באותו קישור.
 * רוצים רק תיקייה אחת? מדביקים קישור לתיקייה בשורה WATCH_FOLDER, בין המירכאות, ומריצים את startAutoConvert.
 * לעצירה: בוחרים את stopAutoConvert ולוחצים "הפעלה".
 */
var WATCH_FOLDER = '';   // ריק = כל ה-Drive (רק קבצים שנוצרו מאז ההפעלה). אפשר להדביק כאן קישור לתיקייה.
var AUTO_EVERY_MIN = 1;
var WORK_FOLDER_NAME = 'Legal Mind - קבצי עבודה של הסוכנים (לא למחוק)';
var AUTO_MAX_MS = 4 * 60 * 1000;

function startAutoConvert() {
  stopAutoConvert_();
  var props = PropertiesService.getUserProperties();
  var m = String(WATCH_FOLDER).match(/[-\w]{25,}/);
  if (m) { DriveApp.getFolderById(m[0]).getName(); props.setProperty('lm_watch', m[0]); }
  else props.deleteProperty('lm_watch');
  var now = new Date();
  props.setProperty('lm_since', new Date(now.getTime() - 60 * 1000).toISOString());
  if (!props.getProperty('lm_start')) props.setProperty('lm_start', new Date(now.getTime() - 60 * 1000).toISOString());
  ScriptApp.newTrigger('autoConvert').timeBased().everyMinutes(AUTO_EVERY_MIN).create();
  hideExistingOriginals_(props);
  console.log('קובצי Word ו-Excel נוצרים אוטומטית: כל מסמך או גיליון שהסוכן יוצר יופיע בתיקייה כקובץ Word או Excel, תוך דקה או שתיים.');
}

function stopAutoConvert() { stopAutoConvert_(); console.log('יצירת קובצי Word ו-Excel האוטומטית כבויה.'); }

function stopAutoConvert_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'autoConvert') ScriptApp.deleteTrigger(t);
  });
}

/** Runs in the background. Never throws: a problem with one file is logged and that file is tried again next time. */
function autoConvert() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    var t0 = Date.now(), props = PropertiesService.getUserProperties();
    var since = props.getProperty('lm_since') || new Date(t0 - 10 * 60 * 1000).toISOString();
    var start = props.getProperty('lm_start') || since;
    var watch = props.getProperty('lm_watch') || '';
    var scanFrom = new Date(t0).toISOString();
    // Drive search can lag a few minutes behind a change, so every run looks 15 minutes further back.
    // Files already copied in their current version are skipped by their saved time stamp.
    var from = new Date(new Date(since).getTime() - 15 * 60 * 1000).toISOString();
    var q = "(mimeType = '" + MIME_GDOC + "' or mimeType = '" + MIME_GSHEET + "') and trashed = false and 'me' in owners" +
            " and modifiedDate > '" + from.replace(/\.\d+Z$/, '') + "'";
    var it = DriveApp.searchFiles(q), cache = {}, finished = true, done = [];
    while (it.hasNext()) {
      if (Date.now() - t0 > AUTO_MAX_MS) { finished = false; break; }
      var f = it.next();
      try {
        var r = autoOne_(f, props, start, watch, cache);
        if (r) done.push(r);
      } catch (err) { console.log('לא הצלחתי ליצור עותק ל"' + f.getName() + '": ' + (err && err.message ? err.message : err)); }
    }
    if (finished) props.setProperty('lm_since', scanFrom);
    console.log(done.length ? 'נוצרו או עודכנו: ' + done.join(', ') : 'אין קבצים חדשים.');
  } catch (err) {
    console.log('יצירת קובצי Word ו-Excel תנסה שוב בעוד ' + AUTO_EVERY_MIN + ' דקות: ' + (err && err.message ? err.message : err));
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

function autoOne_(f, props, start, watch, cache) {
  var id = f.getId(), name = f.getName();
  if (/^tmp-/.test(name)) return null;
  var key = 'lm_m_' + id, twinKey = 'lm_t_' + id;
  var stamp = f.getLastUpdated().toISOString();
  if (props.getProperty(twinKey) === 'off') return null;                   // the twin was deleted on purpose
  // only files CREATED after the start (e.g. by an agent), so the office's existing Sheets and Docs are never copied
  var isNew = f.getDateCreated().toISOString() >= start;
  if (props.getProperty(key) === stamp) {                                  // already copied this version
    if (props.getProperty(twinKey)) hideOriginal_(f, props, cache);        // (files copied by an older version of the tool)
    return null;
  }
  var inWork = inWorkFolder_(f, props, cache);
  var parent = inWork ? null : parentIn_(f, watch, cache);
  if (!inWork && (watch ? !parent : !isNew)) return null;
  if (!parent) {
    var tid = props.getProperty(twinKey), tp = null;
    if (tid) { try { var tps = DriveApp.getFileById(tid).getParents(); if (tps.hasNext()) tp = tps.next(); } catch (e) {} }
    if (inWork && !tid) return null;                                       // a file in the work folder that we never copied
    if (tp) parent = tp; else { var ps = f.getParents(); parent = ps.hasNext() ? ps.next() : DriveApp.getRootFolder(); }
  }

  var isDoc = f.getMimeType() === MIME_GDOC;
  var pkg = isDoc ? docPkgFromGoogle_(id, name) : xlsxPkgFromGoogle_(id);
  if (!pkg) return null;                                                   // still empty: try when it changes
  var ext = isDoc ? 'docx' : 'xlsx', mime = isDoc ? MIME_DOCX : MIME_XLSX;
  var twinName = cleanFileName_(name) + '.' + ext;
  var blob = pkgToBlob_(pkg, twinName, mime);

  var twinId = props.getProperty(twinKey), ok = false;
  if (twinId) {
    var tw = null;
    try { tw = DriveApp.getFileById(twinId); } catch (e) {}
    if (!tw || tw.isTrashed()) { props.setProperty(twinKey, 'off'); props.setProperty(key, stamp); return null; }  // deleted: do not bring it back
    overwrite_(twinId, blob, mime); ok = true;
  }
  if (!ok) {                                   // a new twin; never overwrite another file with the same name
    twinName = uniqueName_(parent, cleanFileName_(name), ext);
    twinId = parent.createFile(blob.setName(twinName)).getId();
    props.setProperty(twinKey, twinId);
  }
  props.setProperty(key, stamp);
  hideOriginal_(f, props, cache);
  return twinName;
}

// The Google original leaves the user's folder: it moves to one work folder, so the folder shows only Word and Excel.
// The agents keep writing to it (Studio finds it by its ID), and its Word or Excel copy keeps updating.
function hideOriginal_(f, props, cache) {
  if (inWorkFolder_(f, props, cache)) return;
  var work = workFolder_(props);
  f.moveTo(work);
  props.setProperty('lm_m_' + f.getId(), DriveApp.getFileById(f.getId()).getLastUpdated().toISOString());
}

function workFolder_(props) {
  var id = props.getProperty('lm_work'), w = null;
  if (id) { try { w = DriveApp.getFolderById(id); if (w.isTrashed()) w = null; } catch (e) { w = null; } }
  if (!w) {
    var it = DriveApp.getRootFolder().getFoldersByName(WORK_FOLDER_NAME);
    w = it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(WORK_FOLDER_NAME);
    w.setDescription('קבצי העבודה של הסוכנים ב-Workspace Studio. התוסף Legal Mind - Word ו-Excel שומר כאן את המקור של Google ' +
                     'ויוצר ממנו את קובצי ה-Word וה-Excel שבתיקיות שלכם. לא למחוק ולא להעביר: הסוכנים ממשיכים לכתוב לקבצים האלה.');
    props.setProperty('lm_work', w.getId());
  }
  return w;
}

// Originals that already have a Word or Excel copy (made before this version) also leave the user's folders.
function hideExistingOriginals_(props) {
  var all = props.getProperties(), n = 0;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('lm_t_') !== 0 || all[k] === 'off') return;
    try {
      var f = DriveApp.getFileById(k.slice(5)), tw = DriveApp.getFileById(all[k]);
      if (f.isTrashed() || tw.isTrashed()) return;
      if (!inWorkFolder_(f, props, {})) { hideOriginal_(f, props, {}); n++; }
    } catch (e) {}
  });
  if (n) console.log('הועברו לתיקיית העבודה ' + n + ' קבצי מקור של Google, שכבר יש להם קובץ Word או Excel.');
}

function inWorkFolder_(f, props, cache) {
  var id = props.getProperty('lm_work');
  if (!id) return false;
  var ps = f.getParents();
  while (ps.hasNext()) if (ps.next().getId() === id) return true;
  return false;
}

// The file's folder if it sits inside the watched folder (any depth). With no watched folder: its first folder.
function parentIn_(file, watch, cache) {
  var ps = file.getParents();
  while (ps.hasNext()) {
    var p = ps.next();
    if (!watch || insideFolder_(p, watch, cache, 0)) return p;
  }
  return null;
}

function insideFolder_(folder, rootId, cache, depth) {
  var id = folder.getId();
  if (id === rootId) return true;
  if (cache.hasOwnProperty(id)) return cache[id];
  if (depth > 25) return false;
  var res = false, ps = folder.getParents();
  while (ps.hasNext() && !res) res = insideFolder_(ps.next(), rootId, cache, depth + 1);
  return (cache[id] = res);
}

/** A Google Doc becomes our own designed docx: its text (as Markdown) goes through the same engine as the Word steps. */
function docPkgFromGoogle_(id, name) {
  var text = exportText_(id, 'text/markdown');
  if (text == null) text = exportText_(id, 'text/plain');
  if (text == null) throw new Error('Google Drive לא החזיר את תוכן המסמך');
  text = text.replace(/^﻿/, '')
             .replace(/\\([\\`*_{}\[\]()#+\-.!|>~<=])/g, '$1')            // Markdown escapes
             .replace(/!\[[^\]]*\]\([^)]*\)/g, '')                          // images
             .replace(/^\s*\*\s+/gm, '- ')
             .replace(/^\s*[-*]\s+\*\*([^*]{1,80})\*\*\s*[:：]?\s*$/gm, '## $1');   // a bold-only bullet is a heading
  if (!text.replace(/\s/g, '')) return null;
  var title = cleanFileName_(name);
  var first = text.replace(/^\s+/, '').split('\n')[0];
  var heading = /^#\s+/.test(first) ? first.replace(/^#\s+/, '').replace(/\*\*/g, '').trim() : '';
  var blocks = parseBlocks_(heading ? text.replace(/^\s*[^\n]*\n?/, '') : text, false);
  blocks.unshift({ k: 'title', text: heading || title });       // the doc's own first heading, or its file name
  if (blocks.length === 1) return null;
  return newDocxPkg_(blocks);
}

function exportText_(id, mime) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=' + encodeURIComponent(mime),
    { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  return r.getResponseCode() < 300 ? r.getBlob().getDataAsString('UTF-8') : null;
}

/** A Google Sheet becomes our own designed xlsx: first row = column names, the rest = rows. */
function xlsxPkgFromGoogle_(id) {
  var ss = SpreadsheetApp.openById(id);
  var sh = ss.getSheets().filter(function (s) { return s.getLastRow() >= 1 && s.getLastColumn() >= 1; })[0];
  if (!sh) return null;
  var vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues()
    .filter(function (r) { return r.join('').trim(); });
  if (!vals.length) return null;
  var header = vals[0].map(function (c) { return String(c).trim(); });
  return newXlsxPkg_(header, vals.slice(1));
}

/* ======================= configuration cards (Studio) ======================= */

function varText_(name, title, hint, multiline) {
  var t = CardService.newTextInput()
    .setFieldName(name)
    .setTitle(title)
    .setHostAppDataSource(
      CardService.newHostAppDataSource().setWorkflowDataSource(
        CardService.newWorkflowDataSource().setIncludeVariables(true)));
  if (hint) t.setHint(hint);
  if (multiline) t.setMultiline(true);
  return t;
}

function folderPicker_(name, title) {
  return CardService.newSelectionInput()
    .setFieldName(name)
    .setTitle(title)
    .setType(CardService.SelectionInputType.MULTI_SELECT)
    .setPlatformDataSource(
      CardService.newPlatformDataSource()
        .setCommonDataSource(CardService.CommonDataSource.DRIVE)
        .setDriveDataSourceSpec(
          CardService.newDriveDataSourceSpec().addItemType(CardService.DriveItemType.FOLDERS)));
}

function card_(header, widgets) {
  var s = CardService.newCardSection().setHeader(header);
  widgets.forEach(function (w) { s.addWidget(w); });
  return CardService.newCardBuilder().addSection(s).build();
}

function onConfigNewWord() {
  return card_('יצירת קובץ Word', [
    varText_('content', 'תוכן הקובץ', 'השורה הראשונה היא כותרת המסמך. אפשר להוסיף משתנה מצעד קודם', true),
    varText_('fileName', 'שם הקובץ', 'בלי סיומת. אפשר להוסיף משתנה, למשל שם הלקוח', false),
    folderPicker_('folder', 'התיקייה שבה הקובץ יישמר')
  ]);
}

function onConfigAppendWord() {
  return card_('הוספה לקובץ Word קיים', [
    varText_('fileLink', 'קישור לקובץ ה-Word', 'מדביקים קישור מ-Drive (שיתוף > העתקת קישור), או מוסיפים משתנה', false),
    varText_('content', 'הטקסט שיתווסף בסוף הקובץ', 'מקלידים טקסט או מוסיפים משתנה מצעד קודם', true)
  ]);
}

function onConfigNewExcel() {
  return card_('יצירת קובץ Excel', [
    varText_('rows', 'תוכן הטבלה', 'השורה הראשונה היא שמות העמודות. בין עמודות מפרידים בנקודה-פסיק ;', true),
    varText_('fileName', 'שם הקובץ', 'בלי סיומת. אפשר להוסיף משתנה', false),
    folderPicker_('folder', 'התיקייה שבה הקובץ יישמר'),
    varText_('columns', 'שמות העמודות (לא חובה)', 'למשל: עסקה, לקוח, מסמך חסר, תשלום הבא. ריק = לפי מה שהסוכן כתב', false)
  ]);
}

function onConfigAppendExcel() {
  return card_('הוספת שורות לקובץ Excel קיים', [
    varText_('fileLink', 'קישור לקובץ ה-Excel', 'מדביקים קישור מ-Drive (שיתוף > העתקת קישור), או מוסיפים משתנה', false),
    varText_('rows', 'מה להוסיף', 'שורה לכל רשומה, עמודות מופרדות ב-; . או "שם עמודה: ערך" בכל שורה', true),
    varText_('sheet', 'שם הגיליון (לא חובה)', 'ריק = הגיליון הראשון בקובץ', false)
  ]);
}

/* ======================= execution (Studio) ======================= */

var lastLink_ = '';

function onExecuteNewWord(e) { return safeRun_(doNewWord_, e); }

function doNewWord_(e) {
  var content = input_(e, 'content');
  var folder = targetFolder_(input_(e, 'folder'));
  var blocks = parseBlocks_(content, true);
  var title = blocks.length && blocks[0].k === 'title' ? blocks[0].text : '';
  var base = cleanFileName_(input_(e, 'fileName') || title || 'מסמך');
  if (!title) blocks.unshift({ k: 'title', text: base });
  if (blocks.length === 1) blocks.push({ k: 'p', text: '(לא התקבל תוכן מהשלב הקודם)' });

  var pkg = newDocxPkg_(blocks);
  var fileName = uniqueName_(folder, base, 'docx');
  var file = folder.createFile(pkgToBlob_(pkg, fileName, MIME_DOCX));
  return output_(viewLink_(file.getId()), 'נוצר קובץ Word: ' + fileName);
}

function onExecuteAppendWord(e) { return safeRun_(doAppendWord_, e); }

function doAppendWord_(e) {
  var id = requireLink_(input_(e, 'fileLink'), 'Word');
  var content = input_(e, 'content');
  var meta = editableMeta_(id);
  if (!String(content).trim()) return output_(viewLink_(id), 'לא התקבל טקסט להוספה, והקובץ לא שונה');

  if (meta.mimeType === MIME_GDOC) {                       // Google Doc given: append there
    var doc = DocumentApp.openById(id);
    writeRich_(doc.getBody(), content, false);
    doc.saveAndClose();
    return output_(viewLink_(id), 'נוסף טקסט למסמך');
  }
  checkType_(meta, MIME_DOCX, 'Word', /\.doc$/i);
  updateOfficeFile_(id, function (pkg) {
    docxAppend_(pkg, parseBlocks_(content, false));
    return {};
  });
  return output_(viewLink_(id), 'נוסף טקסט לקובץ ה-Word: ' + meta.name);
}

function onExecuteNewExcel(e) { return safeRun_(doNewExcel_, e); }

function doNewExcel_(e) {
  var text = input_(e, 'rows');
  var folder = targetFolder_(input_(e, 'folder'));
  var base = cleanFileName_(input_(e, 'fileName') || 'טבלה');
  var cols = input_(e, 'columns').split(/[,;|\n]/).map(function (c) { return c.trim(); }).filter(String);
  var rec = parseRecords_(text, cols, '');
  var header = cols.length ? cols.slice() : (rec.header || []);
  var rows = rec.rows.map(function (r) {
    if (r.pos) return r.pos;
    var out = [], rkeys = Object.keys(r.map), at = assignCols_(rkeys, header);
    rkeys.forEach(function (k, ki) {
      var i = at[ki];
      if (i < 0 || out[i] != null) { header.push(k); i = header.length - 1; }
      out[i] = r.map[k];
    });
    return out;
  });
  if (!header.length) {
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0) || 1;
    for (var c = 0; c < width; c++) header.push('עמודה ' + (c + 1));
  }
  var pkg = newXlsxPkg_(header, rows);
  var fileName = uniqueName_(folder, base, 'xlsx');
  var file = folder.createFile(pkgToBlob_(pkg, fileName, MIME_XLSX));
  return output_(viewLink_(file.getId()), 'נוצר קובץ Excel: ' + fileName + ' (' + (rows.length === 1 ? 'שורה אחת' : rows.length + ' שורות') + ')');
}

function onExecuteAppendExcel(e) { return safeRun_(doAppendExcel_, e); }

function doAppendExcel_(e) {
  var id = requireLink_(input_(e, 'fileLink'), 'Excel');
  var text = input_(e, 'rows');
  var sheetName = input_(e, 'sheet').trim();
  var meta = editableMeta_(id);
  if (!String(text).trim()) return output_(viewLink_(id), 'לא התקבלו שורות להוספה, והקובץ לא שונה');

  if (meta.mimeType === MIME_GSHEET) {
    var n = appendToGoogleSheet_(id, text, sheetName);
    return output_(viewLink_(id), rowsMsg_(n) + ' לטבלה');
  }
  checkType_(meta, MIME_XLSX, 'Excel', /\.(xls|xlsm|xlsb|csv)$/i);
  var res = updateOfficeFile_(id, function (pkg) { return xlsxAppend_(pkg, text, sheetName); });
  return output_(viewLink_(id), res.added ? rowsMsg_(res.added) + ' לקובץ ה-Excel: ' + meta.name
                                          : 'לא נמצאו שורות להוספה, והקובץ לא שונה');
}

function rowsMsg_(n) { return n === 1 ? 'נוספה שורה אחת' : 'נוספו ' + n + ' שורות'; }

/* ======================= reading the agent's text ======================= */

var HEB_RE = /[\u0590-\u05FF]/;

// Markdown leftovers that Gemini writes: links, code marks, quote marks, heading hashes inside cells.
function tidy_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    // the label Studio shows before each list item ("list_item: ...")
    .replace(/^([ \t]*(?:[-*\u2022][ \t]*)?)list_item[ \t]*:[ \t]*/gim, '$1')
    // source links that Studio adds to Gemini's answer ("מתוך https://www.google.com/url?q=...")
    .replace(/\[([^\]]+)\]\(https?:\/\/www\.google\.com\/url\?[^)\s]*\)/g, '$1')
    .replace(/^\s*(?:[-*•]\s*)?(?:על בסיס|בהתבסס על|מבוסס על|לפי|מתוך|מהקובץ|מקור:?)\s*\(?https?:\/\/www\.google\.com\/url\?[^\s)]*\)?\s*[:.]?\s*$/, '')
    .replace(/\s*(?:מתוך|מהקובץ|בקובץ|מקור:|על בסיס|בהתבסס על)?\s*\(?https?:\/\/www\.google\.com\/url\?[^\s)]*\)?/g, '')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)')
    .replace(/`+/g, '')
    .replace(/\s+$/, '');
}

function isSepLine_(l) { return /^[\s|:\-–—=+_*]+$/.test(l) && /[-–—=_*]{3,}|\|/.test(l); }

function isTableLine_(l) { return l.indexOf('|') >= 0 || l.indexOf('\t') >= 0 || l.split(';').length >= 3; }

function splitCells_(l) {
  var sep = l.indexOf('\t') >= 0 ? '\t' : (l.indexOf('|') >= 0 ? '|' : ';');
  var cells = l.split(sep).map(function (c) { return c.replace(/\*\*|__/g, '').trim(); });
  if (sep === '|') {
    if (cells.length && cells[0] === '') cells.shift();
    if (cells.length && cells[cells.length - 1] === '') cells.pop();
  }
  return cells;
}

/** Turns free text into blocks: title / h / p / li / table. */
function parseBlocks_(text, isNewDoc) {
  var lines = String(text == null ? '' : text).replace(/\r\n?|\u2028|\u2029/g, '\n').split('\n').map(tidy_);
  var blocks = [], i = 0;

  if (isNewDoc) {
    while (i < lines.length && !lines[i].trim()) i++;
    if (i < lines.length && !isTableLine_(lines[i]) && lines[i].length <= 150) {
      blocks.push({ k: 'title', text: lines[i].replace(/^\s*#+\s*/, '').replace(/\*\*|__/g, '').trim() });
      i++;
    }
  }

  while (i < lines.length) {
    var line = lines[i];
    if (!line.trim() || isSepLine_(line)) { i++; continue; }
    if (isTableLine_(line)) {
      var rows = [];
      while (i < lines.length && (isTableLine_(lines[i]) || isSepLine_(lines[i]))) {
        if (!isSepLine_(lines[i])) rows.push(splitCells_(lines[i]));
        i++;
      }
      if (rows.length === 1 && rows[0].length < 2) blocks.push({ k: 'p', text: rows[0].join(' ') });
      else blocks.push({ k: 'table', rows: rows });
      continue;
    }
    var t = line.replace(/^\s*>\s?/, '');
    var m;
    if (/^\s*#{1,6}\s+/.test(t)) {
      blocks.push({ k: 'h', text: t.replace(/^\s*#{1,6}\s+/, '').replace(/\*\*|__/g, '').trim() });
    } else if (/^\s*\*\*[^*]{1,80}\*\*\s*[:：]?\s*$/.test(t) ||
               (/[:：]\s*$/.test(t) && t.replace(/\*\*/g, '').trim().length <= 60 && !/^\s*([-*•]|\d+[.)])\s/.test(t))) {
      blocks.push({ k: 'h', text: t.replace(/\*\*|__/g, '').trim() });
    } else if ((m = t.match(/^\s*([-*•●▪◦])\s+(.*)$/))) {
      blocks.push({ k: 'li', text: '•  ' + m[2].trim() });
    } else if ((m = t.match(/^\s*(\d+[.)])\s+(.*)$/))) {
      blocks.push({ k: 'li', text: m[1] + ' ' + m[2].trim() });
    } else {
      blocks.push({ k: 'p', text: t.trim() });
    }
    i++;
  }
  return blocks;
}

function normKey_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u200E\u200F\u202A-\u202E*_"'`׳״:：.()[\]{}]/g, '')
    .replace(/[\-–—\/\\]+/g, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

// Words an office table uses for the same column (Gemini writes "ת.ז" in one run and "מספר זהות" in the next).
var SYNONYMS_ = [
  ['תז', 'תעודת זהות', 'מספר זהות', 'מס זהות', 'מספר תעודת זהות', 'מספר תז', 'חפ', 'מספר חברה', 'מספר תאגיד', 'ער', 'מספר עמותה',
   'דרכון', 'מספר דרכון', 'מזהה', 'מספר מזהה', 'id', 'מספר זיהוי', 'מס זיהוי', 'זיהוי', 'זהות', 'תז חפ', 'תזחפ', 'מספר רישום',
   'מספר תעודה', 'תעודה', 'מס רישום', 'מספר זהות חפ', 'תז חפ', 'מספר זהות חברה', 'מספר זיהוי חפ'],
  ['שם', 'שם מלא', 'שם הבעלים', 'בעלים', 'הבעלים', 'בעל הזכויות', 'בעלי הזכויות', 'שם בעל הזכויות',
   'שם בעל הנכס', 'בעל הנכס', 'בעלי הנכס', 'שם בעלי הנכס', 'שם בעלים', 'בעל', 'בעלי', 'שם הבעלים הרשום', 'הבעלים הרשומים', 'שם הבעל'],
  ['שם הלקוח', 'לקוח', 'הלקוח', 'שם לקוח'],
  ['חלק', 'חלק בנכס', 'החלק בנכס', 'חלקים', 'חלק בזכויות', 'שיעור החזקה', 'שיעור', 'שיעור הבעלות', 'שיעור בעלות',
   'חלק בבעלות', 'בעלות', 'חלק בזכות', 'החלק', 'חלקו בנכס', 'חלקה בנכס', 'חלק יחסי'],
  ['הערות', 'הערה', 'הערות נוספות', 'פרטים נוספים', 'הערה לבדיקה'],
  ['טלפון', 'נייד', 'מספר טלפון', 'טל', 'מספר נייד'],
  ['כתובת', 'מען', 'כתובת מלאה'],
  ['מספר תיק', 'תיק', 'מס תיק'],
  ['סכום', 'סך', 'סכום כולל', 'סך הכל'],
  ['דוא"ל', 'דואל', 'אימייל', 'מייל', 'email']
].map(function (g) { return g.map(normKey_); });

function synGroup_(k) {
  for (var i = 0; i < SYNONYMS_.length; i++) if (SYNONYMS_[i].indexOf(k) >= 0) return i;
  return -1;
}

/** Index of the column whose name matches the key: same name, then one name containing the other
 *  ("תשלום הבא" / "מועד תשלום הבא"), then a word with the same meaning ("ת.ז" / "מספר זהות"). */
function matchHead_(key, names) {
  var k = normKey_(key), i;
  if (!k) return -1;
  for (i = 0; i < names.length; i++) if (normKey_(names[i]) === k) return i;
  // whole words only: "חלק" is inside "חלק בנכס", but not inside "תת חלקה"
  var words = function (s) { return s.split(' ').map(function (w) { return w.replace(/^ה(?=\S{3,})/, ''); }); };
  var within = function (a, b) { var wb = words(b); return words(a).every(function (w) { return wb.indexOf(w) >= 0; }); };
  var best = -1, bestLen = 0;
  for (i = 0; i < names.length; i++) {
    var n = normKey_(names[i]);
    if (n.length >= 3 && k.length >= 3 && (within(n, k) || within(k, n)) && Math.min(n.length, k.length) > bestLen) {
      best = i; bestLen = Math.min(n.length, k.length);
    }
  }
  if (best >= 0) return best;
  var g = synGroup_(k);
  if (g >= 0) for (i = 0; i < names.length; i++) if (synGroup_(normKey_(names[i])) === g) return i;
  return -1;
}

function headWords_(s) {
  return normKey_(s).split(' ').map(function (w) { return w.replace(/^ה(?=\S{3,})/, ''); }).filter(function (w) { return w.length >= 3; });
}
function bigrams_(s) {
  var t = normKey_(s).replace(/ /g, ''), out = [];
  for (var i = 0; i < t.length - 1; i++) out.push(t.substr(i, 2));
  return out;
}

/** Column index for every key of one row (-1 = a new column). Each column is used once per row.
 *  A key that matched no free column goes to the free column it shares a word with
 *  ("מספר זיהוי" -> the empty "מספר זהות"), when exactly one free column is the closest. */
function assignCols_(keys, names) {
  var used = {}, res = [], left = [];
  keys.forEach(function (key, ki) {
    var i = matchHead_(key, names);
    if (i >= 0 && !used[i]) { used[i] = true; res[ki] = i; } else { res[ki] = -1; left.push(ki); }
  });
  left.forEach(function (ki) {
    var kw = headWords_(keys[ki]), kb = bigrams_(keys[ki]), best = -1, bestScore = 0, tie = false;
    for (var i = 0; i < names.length; i++) {
      if (used[i]) continue;
      var nw = headWords_(names[i]);
      var shared = kw.filter(function (w) { return nw.indexOf(w) >= 0; }).length;
      if (!shared) continue;
      var nb = bigrams_(names[i]), common = kb.filter(function (b) { return nb.indexOf(b) >= 0; }).length;
      var score = shared * 10 + (2 * common) / Math.max(1, kb.length + nb.length);
      if (score > bestScore) { best = i; bestScore = score; tie = false; } else if (score === bestScore) tie = true;
    }
    if (best >= 0 && !tie) { used[best] = true; res[ki] = best; }
  });
  // same number of fields as columns: the fields left over go to the columns left empty, in order
  if (keys.length === names.length) {
    var restK = [], restN = [], i;
    for (i = 0; i < keys.length; i++) if (res[i] < 0) restK.push(i);
    for (i = 0; i < names.length; i++) if (!used[i] && String(names[i]).trim()) restN.push(i);
    if (restK.length && restK.length === restN.length) restK.forEach(function (ki, j) { res[ki] = restN[j]; used[restN[j]] = true; });
  }
  return res;
}

var KVG_RE = /^([^:：]{1,40}?)\s*[:：]\s*(.+)$/;

// a value without the sentence's closing period ("15.01.2027." -> "15.01.2027")
function cleanVal_(v) { return String(v).trim().replace(/\s*[.。]+$/, '').trim(); }

/**
 * Records written as a list (what Gemini writes when asked for a table):
 *   עסקת גבעתיים            <- the record's name
 *   - לקוח: נועה כהן         <- field: value
 *   - מסמך חסר: אישור עירייה
 * or on one line: "עסקת גבעתיים - לקוח: נועה כהן, מסמך חסר: אישור עירייה".
 * Fields that repeat in at least two records are the table; lists with other shapes are left out.
 */
function groupedRecords_(raw, headerNames, titleHint) {
  var items = [];
  raw.forEach(function (l) {
    if (isSepLine_(l)) { items.push({ t: 'blank' }); return; }
    var bullet = /^\s*(?:[-*•●▪◦]|\d+[.)])\s+/.test(l);
    var s = stripLine_(l).trim();
    if (!s) { items.push({ t: 'blank' }); return; }
    // "name - field: value" or "name: field: value" at the start of a line: the name is the record's title
    var TITLE_DASH = /^(.{1,80}?)\s+[-–—]\s+([^:：\d][^:：]{0,29}[:：]\s*\S.*)$/;
    var TITLE_COLON = /^(.{1,80}?)\s*[:：]\s*([^:：\d][^:：]{0,29}[:：]\s*\S.*)$/;
    var parts = s.split(/\s*[;,]\s*(?=[^,;:：\d][^,;:：]{0,29}[:：]\s*\S)/);
    if (parts.length >= 2 && parts.slice(1).every(function (p) { return KVG_RE.test(p); })) {
      var m1 = parts[0].match(TITLE_DASH) || parts[0].match(TITLE_COLON);
      if (m1) { items.push({ t: 'text', text: m1[1].trim(), bullet: false }); parts[0] = m1[2]; }
      else if (!KVG_RE.test(parts[0])) { items.push({ t: 'text', text: parts.shift().trim(), bullet: false }); }
      parts.forEach(function (p) { var m = p.match(KVG_RE); items.push({ t: 'kv', key: m[1].trim(), val: cleanVal_(m[2]) }); });
      return;
    }
    var mt = s.match(TITLE_COLON);
    if (mt && !bullet) {
      var inner = mt[2].match(KVG_RE);
      items.push({ t: 'text', text: mt[1].trim(), bullet: false });
      items.push({ t: 'kv', key: inner[1].trim(), val: cleanVal_(inner[2]) });
      return;
    }
    var m = s.match(KVG_RE);
    if (m) { items.push({ t: 'kv', key: m[1].trim(), val: cleanVal_(m[2]) }); return; }
    if (/[:：]\s*$/.test(s)) { items.push({ t: 'head', text: s.replace(/[:：]\s*$/, '').trim() }); return; }
    items.push({ t: 'text', text: s, bullet: bullet });
  });

  var groups = [], g = null;
  var close = function () { if (g && g.kv.length) groups.push(g); g = null; };
  items.forEach(function (it, k) {
    var next = items[k + 1];
    if (it.t === 'kv') {
      if (!g) g = { title: '', kv: [] };
      if (g.kv.some(function (p) { return normKey_(p.key) === normKey_(it.key); })) { close(); g = { title: '', kv: [] }; }
      g.kv.push(it);
    } else if ((it.t === 'text' || it.t === 'head') && it.text.length <= 80 && next && next.t === 'kv') {
      close(); g = { title: it.text, kv: [] };
    } else if (it.t === 'text' && !it.bullet && g && g.kv.length && items[k - 1] && items[k - 1].t === 'kv') {
      g.kv[g.kv.length - 1].val += ' ' + it.text;      // a value that continues on the next line
    } else {
      close();
    }
  });
  close();

  // "תת חלקה 1: דוד לוי" = a column name with its value ("תת חלקה" = 1), then the record's name (דוד לוי)
  if (headerNames && headerNames.length) {
    groups.forEach(function (gr) {
      gr.kv.forEach(function (p) {
        var k = normKey_(p.key);
        if (headerNames.some(function (h) { return normKey_(h) === k; })) return;
        for (var i = 0; i < headerNames.length; i++) {
          var h = normKey_(headerNames[i]);
          if (!h || k.indexOf(h + ' ') !== 0) continue;
          var rest = p.key.trim().split(/\s+/).slice(String(headerNames[i]).trim().split(/\s+/).length).join(' ');
          if (rest && rest.length <= 12 && !gr.title) { gr.title = p.val; p.key = headerNames[i]; p.val = rest; }
          break;
        }
      });
      // a title that is itself "column + value" ("תת חלקה 8") goes to that column
      if (gr.title) {
        var t = normKey_(gr.title);
        for (var j = 0; j < headerNames.length; j++) {
          var hh = normKey_(headerNames[j]);
          if (!hh || t.indexOf(hh + ' ') !== 0) continue;
          var r2 = String(gr.title).trim().split(/\s+/).slice(String(headerNames[j]).trim().split(/\s+/).length).join(' ');
          if (r2 && r2.length <= 12 && !gr.kv.some(function (p) { return matchHead_(p.key, [headerNames[j]]) >= 0; })) {
            gr.kv.unshift({ t: 'kv', key: headerNames[j], val: r2 });
            gr.title = '';
          }
          break;
        }
      }
    });
  }

  var cnt = {};
  groups.forEach(function (gr) {
    var seen = {};
    gr.kv.forEach(function (p) { var n = normKey_(p.key); if (!seen[n]) { seen[n] = 1; cnt[n] = (cnt[n] || 0) + 1; } });
  });
  var common = Object.keys(cnt).filter(function (n) { return cnt[n] >= 2; });
  var kept;
  if (groups.length >= 2 && common.length) {
    kept = groups.filter(function (gr) {
      return gr.kv.filter(function (p) { return common.indexOf(normKey_(p.key)) >= 0; }).length >= Math.min(2, common.length);
    });
    if (kept.length < 2) return null;
  } else if (groups.length === 1) {
    // one record on its own (a loop step gets one item at a time): accept it when its fields are the table's columns
    var only = groups[0], hn = headerNames || [];
    var hits = only.kv.filter(function (p) { return matchHead_(p.key, hn) >= 0; }).length;
    if (!(only.kv.length >= 2 && (hn.length ? hits >= 2 : only.kv.length >= 3))) return null;
    kept = [only];
  } else {
    return null;
  }

  var keys = [];
  kept.forEach(function (gr) { gr.kv.forEach(function (p) { if (!keys.some(function (x) { return normKey_(x) === normKey_(p.key); })) keys.push(p.key); }); });
  var titleName = null;
  if (kept.some(function (gr) { return gr.title; })) {
    var pool = (headerNames || []).filter(function (h) {
      return h && !keys.some(function (k) { return matchHead_(k, [h]) >= 0; });
    });
    titleName = pool.length ? pool[0] : (titleHint || 'פריט');
  }
  var rows = kept.map(function (gr) {
    var map = {};
    if (titleName && gr.title) map[titleName] = gr.title;
    gr.kv.forEach(function (p) { map[p.key] = p.val; });
    return { map: map };
  });
  return { header: (headerNames || []).length ? null : (titleName ? [titleName] : []).concat(keys), rows: rows };
}

function stripLine_(l) {
  return tidy_(l).replace(/^\s*(?:[-*•●▪◦]|\d+[.)])\s+/, '').replace(/\*\*|__/g, '').replace(/^\s*#+\s*/, '');
}

/**
 * Rows for Excel from free text. Returns { header: [names] | null, rows: [{pos:[..]} | {map:{name:value}}] }.
 * headerNames = the column names already in the file ([] for a new file).
 */
/** One record written on one line, in any of the ways Gemini writes it:
 *  "תת חלקה 4: שרה כהן, ת.ז 000000141; חלק בנכס: 1/3 | הערות: ..." -> one "name: value" line per field.
 *  Parts are split at ";", "|" and ", " (not inside "450,000"). A part is a field when it is "name: value", or
 *  (with the table's columns known) starts with a column name followed by a value. Any other part continues
 *  the previous value, so free text with commas stays in its cell. Returns null when the line is not a record. */
function recordLine_(line, headerNames, titleHint) {
  var heads = (headerNames || []).filter(function (h) { return String(h).trim(); });
  var body = String(line).replace(/\*\*|__/g, '').replace(/^[\s>•*\-–|]+/, '').replace(/^\d{1,3}[.)]\s+/, '').replace(/^list_item\s*:\s*/i, '').replace(/[\s|]+$/, '');
  if (!/[:：]/.test(body) && !heads.length) return null;
  var raw = body.split(/\s*(?:[;|]|,(?=\s))\s*/).filter(function (x) { return x.trim(); });
  if (!raw.length) return null;
  var dm = raw[0].match(/^([^:：]{1,40}?)\s+[-–—]\s+(.+)$/);
  if (dm) raw.splice(0, 1, dm[1], dm[2]);
  var cm = raw[0].match(/^([^:：]{1,40}?)\s*[:：]\s*([^:：]{1,40}?\s*[:：]\s*.+)$/);
  if (cm) raw.splice(0, 1, cm[1], cm[2]);

  // positional row: "תת חלקה 1, דוד לוי, 000000117, בשלמות, אין" = the columns in order, split at ", " only.
  // The first value may carry its column name ("תת חלקה 1"); everything after the last-but-one column belongs to the
  // last column (free text, which may hold ";" or "label: text").
  var pc = /[|	]/.test(body) ? [] : body.split(/\s*,(?=\s)\s*/).filter(function (x) { return x.trim(); });
  if (heads.length >= 2 && pc.length >= heads.length
      && !pc.slice(0, heads.length - 1).some(function (x) { return /[:：;]/.test(x); })
      && pc.filter(function (x) { return heads.some(function (h) { return normKey_(h) === normKey_(x); }); }).length < 2) {
    var first = pc[0].trim(), h0 = String(heads[0]).trim();
    if (first.indexOf(h0) === 0 && first.length > h0.length) first = first.slice(h0.length).trim();
    var vals = [first].concat(pc.slice(1, heads.length - 1).map(function (x) { return x.trim(); }));
    vals.push(pc.slice(heads.length - 1).map(function (x) { return x.trim(); }).join(', '));
    // a "label: text" inside a value must not read as a new field later on
    var posOut = heads.map(function (h, k) { return h + ': ' + String(vals[k]).replace(/\s*[:：]\s*/g, ' – '); });
    posOut.push('');
    return posOut;
  }

  var isLabel = function (label) {
    if (!normKey_(label)) return false;
    return heads.length ? matchHead_(label, heads) >= 0 : synGroup_(normKey_(label)) === 0;
  };
  var bareSplit = function (s) {           // "ת.ז 000000141" -> ["ת.ז", "000000141"]
    var w = s.trim().split(/\s+/);
    for (var n = Math.min(3, w.length - 1); n >= 1; n--) {
      var label = w.slice(0, n).join(' ');
      if (isLabel(label)) return [label, w.slice(n).join(' ')];
    }
    return null;
  };
  var kvOf = function (s) {
    var m = s.trim().match(KVG_RE);
    return m && m[1].trim().split(/\s+/).length <= 5 ? [m[1].trim(), m[2].trim()] : null;
  };

  var segs = [], titleVal = null;
  raw.forEach(function (s, j) {
    var kv = kvOf(s);
    if (kv) {
      if (j === 0 && !isLabel(kv[0])) {     // "תת חלקה 1: דוד לוי" = column + value, then the record's title
        var b0 = bareSplit(kv[0]);
        if (b0 && b0[1].split(/\s+/).length <= 2) { segs.push({ key: b0[0], val: b0[1], title: true }); titleVal = kv[1]; return; }
        var b1 = bareSplit(kv[1]);              // "נועה כהן: תיק 0789" = the record's title, then a field
        if (!b0 && b1 && raw.length > 1) { titleVal = kv[0]; segs.push({ key: b1[0], val: b1[1] }); return; }
      }
      segs.push({ key: kv[0], val: kv[1], title: j === 0 && kv[1].split(/\s+/).length <= 2 }); return;
    }
    var later = raw.slice(j + 1).some(function (x) { return kvOf(x) || bareSplit(x); });
    var bs = bareSplit(s);
    if (bs && j > 0 && heads.length) {      // "..., ח.פ 510000002" after the ID column is filled = more text for the previous field
      var hi = matchHead_(bs[0], heads);
      if (hi >= 0 && segs.some(function (x) { return x.key && matchHead_(x.key, heads) === hi; })) bs = null;
    }
    if (bs && (later || j === 0 || (bs[1].split(/\s+/).length === 1 && /\d/.test(bs[1])))) {
      segs.push({ key: bs[0], val: bs[1], title: j === 0 }); return;
    }
    var prev = segs[segs.length - 1];
    if (j === 0 && raw.length > 1) { titleVal = s.trim(); return; }   // "נועה כהן: מספר תיק: 0789 | ..."
    if (prev && prev.title && titleVal === null && segs.length === 1) { titleVal = s.trim(); return; }
    if (prev) { prev.val += ', ' + s.trim(); return; }
    segs.push({ text: s.trim() });
  });
  var fields = segs.filter(function (x) { return x.key; });
  if (fields.length + (titleVal !== null ? 1 : 0) < 2 || segs.some(function (x) { return x.text; })) return null;
  var out = [];
  if (titleVal !== null) {
    var at = heads.length ? assignCols_(fields.map(function (x) { return x.key; }), heads) : [];
    var free = heads.filter(function (h, i) { return at.indexOf(i) < 0; });
    out.push((free.length ? free[0] : (titleHint || 'פריט')) + ': ' + titleVal);
  }
  fields.forEach(function (x) { out.push(x.key + ': ' + x.val); });
  out.push('');
  return out;
}

function parseRecords_(text, headerNames, titleHint) {
  var norm = (headerNames || []).map(normKey_);
  var raw = String(text == null ? '' : text).replace(/\r\n?|\u2028|\u2029/g, '\n').split('\n')
    .reduce(function (acc, l) { var r = recordLine_(l, headerNames, titleHint); return acc.concat(r || [l]); }, []);
  var lines = raw.map(function (l) { return isSepLine_(l) ? '' : stripLine_(l); });
  var nonEmpty = lines.filter(function (l) { return l.trim(); });
  if (!nonEmpty.length) return { header: null, rows: [] };

  // 1) table lines. When the text also has a title, headings or bullets, the largest block of table lines is the table.
  var isSep = function (l) { return /[|\t;]/.test(l); };
  var sepLines = nonEmpty.filter(isSep);
  var blocks = [], curB = [];
  lines.forEach(function (l, k) {
    if (isSep(l)) curB.push(l);
    else if (!l.trim() && isSepLine_(raw[k]) && curB.length) { /* markdown |---| row inside a table */ }
    else { if (curB.length) blocks.push(curB); curB = []; }
  });
  if (curB.length) blocks.push(curB);
  var best = blocks.reduce(function (m, b) { return b.length > m.length ? b : m; }, []);
  var tCells = (best.length >= 2 ? best : sepLines).map(splitCells_);
  var tKv = tCells.reduce(function (n, r) { return n + r.filter(function (c) { return KVG_RE.test(c); }).length; }, 0);
  var tAll = tCells.reduce(function (n, r) { return n + r.length; }, 0);
  if (sepLines.length && (sepLines.length >= Math.ceil(nonEmpty.length / 2) || best.length >= 2) && tKv * 2 < tAll) {
    var rows = (best.length >= 2 ? best : sepLines).map(splitCells_).filter(function (r) { return r.some(function (c) { return c; }); });
    var first = rows[0] || [];
    var hits = first.filter(function (c) { return c && matchHead_(c, headerNames) >= 0; }).length;
    var isHeader = norm.length ? (hits >= Math.max(1, Math.ceil(first.filter(String).length / 2))) : true;
    if (isHeader && rows.length) {
      var head = rows.shift();
      return {
        header: head,
        rows: rows.map(function (r) {
          var map = {};
          r.forEach(function (v, k) { if (head[k]) map[head[k]] = v; else map['עמודה ' + (k + 1)] = v; });
          return { map: map };
        })
      };
    }
    return { header: null, rows: rows.map(function (r) { return { pos: r }; }) };
  }

  // 1b) Studio flattens a Markdown table into comma lines: a block of lines with the same number of commas is a table
  var commas = function (l) { return (l.match(/,/g) || []).length; };
  var cBlocks = [], cb = [];
  lines.forEach(function (l) {
    if (l.trim() && commas(l) > 0 && (!cb.length || commas(l) === commas(cb[0]))) cb.push(l);
    else { if (cb.length) cBlocks.push(cb); cb = (l.trim() && commas(l) > 0) ? [l] : []; }
  });
  if (cb.length) cBlocks.push(cb);
  var cBest = cBlocks.reduce(function (m, b) { return b.length > m.length ? b : m; }, []);
  var kvCells = cBest.reduce(function (n, l) { return n + l.split(',').filter(function (c) { return KVG_RE.test(c.trim()); }).length; }, 0);
  var allCells = cBest.reduce(function (n, l) { return n + l.split(',').length; }, 0);
  if ((cBest.length >= 3 || (cBest.length === 2 && commas(cBest[0]) >= 2)) && kvCells * 2 < allCells) {
    var crow = cBest.map(function (l) { return l.split(',').map(function (c) { return c.replace(/\*\*|__/g, '').trim(); }); });
    var cfirst = crow[0], chits = cfirst.filter(function (c) { return c && matchHead_(c, headerNames) >= 0; }).length;
    if (!norm.length || chits >= Math.max(1, Math.ceil(cfirst.length / 2))) {
      var chead = crow.shift();
      return { header: chead, rows: crow.map(function (r) {
        var map = {}; r.forEach(function (v, k) { map[chead[k] || ('עמודה ' + (k + 1))] = v; }); return { map: map };
      }) };
    }
    if (norm.length && cfirst.length === norm.length) return { header: null, rows: crow.map(function (r) { return { pos: r }; }) };
  }

  // 1c) records written as a list: a name line and "field: value" lines under it
  var grouped = groupedRecords_(raw, headerNames, titleHint);
  if (grouped) return grouped;

  // 2) "column name: value" lines
  var KV = /^\s*([^:：]{1,60}?)\s*[:：]\s*(.*)$/;
  var kvKeys = nonEmpty.map(function (l) { var m = l.match(KV); return m && (norm.length || m[2].trim()) ? m[1] : null; })
                       .filter(function (k) { return k && (!norm.length || matchHead_(k, headerNames) >= 0); });
  if (kvKeys.length && (norm.length || kvKeys.length >= 2)) {
    var recs = [], cur = {}, lastKey = null;
    var push = function () { if (Object.keys(cur).length) recs.push({ map: cur }); cur = {}; lastKey = null; };
    // a short label that is not a column yet ("תאריך יעד: ...") becomes a new column; a long one is text
    var isField = function (key, value) {
      if (!norm.length || matchHead_(key, headerNames) >= 0) return true;
      return !!value && key.length <= 25 && key.split(/\s+/).length <= 3 && !/[.!?,;]/.test(key);
    };
    lines.forEach(function (l) {
      if (!l.trim()) { push(); return; }
      var m = l.match(KV);
      var key = m ? m[1].trim() : null;
      if (key && isField(key, m[2].trim())) {
        var dup = Object.keys(cur).some(function (k) { return normKey_(k) === normKey_(key); });
        if (dup) push();
        cur[key] = cleanVal_(m[2]);
        lastKey = key;
      } else if (lastKey) {
        cur[lastKey] = (cur[lastKey] ? cur[lastKey] + ' ' : '') + l.trim();
      }
    });
    push();
    if (recs.length) return { header: null, rows: recs };
  }

  // 3) one value per line
  return {
    header: null,
    rows: nonEmpty.map(function (l) {
      var parts = l.split(',');
      if (norm.length > 1 && parts.length === norm.length) return { pos: parts.map(function (p) { return p.trim(); }) };
      return { pos: [l.trim()] };
    })
  };
}

/* ======================= Word: XML writer ======================= */

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// English words, links and the digits that belong to them ("Draft v2", "Windows 11") stay one left-to-right unit.
var LATIN_RE = /https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|[A-Za-z][A-Za-z0-9.\-_\/&@+#'’]*(?:[ \u00A0]+[A-Za-z0-9][A-Za-z0-9.\-_\/&@+#'’]*)*/g;

function splitLatin_(s) {
  var out = [], last = 0, m;
  LATIN_RE.lastIndex = 0;
  while ((m = LATIN_RE.exec(s))) {
    var tok = m[0].replace(/[.,;:!?'’")\]}\-\u00A0 ]+$/, '');
    if (!tok) continue;
    if (m.index > last) out.push({ t: s.slice(last, m.index), latin: false });
    out.push({ t: tok, latin: true });
    last = m.index + tok.length;
    LATIN_RE.lastIndex = last;
  }
  if (last < s.length) out.push({ t: s.slice(last), latin: false });
  return out;
}

function splitBold_(s) {
  var parts = String(s).split('**');
  if (parts.length < 3 || parts.length % 2 === 0) return [{ t: String(s).replace(/\*\*/g, ''), b: false }];
  return parts.map(function (p, i) { return { t: p, b: i % 2 === 1 }; }).filter(function (x) { return x.t; });
}

/** o: { ours, bold, size (half-points), color, rtl } */
function runsXml_(text, o) {
  var out = '';
  splitBold_(text).forEach(function (seg) {
    var pieces = o.rtl ? splitLatin_(seg.t) : [{ t: seg.t, latin: true }];
    pieces.forEach(function (p) {
      if (!p.t) return;
      var rpr = '';
      if (o.ours) rpr += '<w:rFonts w:ascii="' + STYLE.font + '" w:hAnsi="' + STYLE.font + '" w:cs="' + STYLE.font + '"/>';
      if (o.bold || seg.b) rpr += '<w:b/><w:bCs/>';
      if (o.color) rpr += '<w:color w:val="' + o.color + '"/>';
      if (o.size) rpr += '<w:sz w:val="' + o.size + '"/><w:szCs w:val="' + o.size + '"/>';
      if (o.rtl && !p.latin) rpr += '<w:rtl/>';
      String(p.t).split('\t').forEach(function (chunk, k) {
        if (k > 0) out += '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:tab/></w:r>';
        if (chunk) out += '<w:r>' + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc_(chunk) + '</w:t></w:r>';
      });
    });
  });
  return out;
}

function paraXml_(text, kind, ours, inHebTable) {
  var heb = HEB_RE.test(text) || !!inHebTable;
  var bidi = heb ? '<w:bidi/>' : (ours ? '<w:bidi w:val="0"/>' : '');
  var ppr = '', run = { ours: ours, rtl: heb };
  if (kind === 'title') {
    ppr = bidi + '<w:spacing w:before="0" w:after="40"/><w:jc w:val="center"/>';
    run.bold = true; if (ours) { run.size = 36; run.color = STYLE.navy; }
  } else if (kind === 'date') {
    ppr = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="' + STYLE.navy + '"/></w:pBdr>' + bidi +
          '<w:spacing w:before="0" w:after="240"/><w:jc w:val="center"/>';
    run.size = 20; run.color = STYLE.gray;
  } else if (kind === 'h') {
    ppr = '<w:keepNext/>' + bidi + '<w:spacing w:before="240" w:after="80"/>';
    run.bold = true; if (ours) { run.size = 26; run.color = STYLE.navy; }
  } else if (kind === 'cell' || kind === 'hcell') {
    ppr = bidi + '<w:spacing w:before="0" w:after="0"/>';
    if (ours) run.size = 22;
    if (kind === 'hcell') { run.bold = true; if (ours) run.color = STYLE.navy; }
  } else {   // p, li
    ppr = bidi + (ours ? '<w:spacing w:before="0" w:after="' + (kind === 'li' ? 60 : 120) + '" w:line="276" w:lineRule="auto"/>' : '');
    if (ours) run.size = 24;
  }
  return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + runsXml_(text, run) + '</w:p>';
}

function tableXml_(rows, ours) {
  var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
  if (!width) return '';
  var heb = rows.some(function (r) { return r.some(function (c) { return HEB_RE.test(c); }); });
  var colW = Math.floor(9638 / width);
  var b = function (side) { return '<w:' + side + ' w:val="single" w:sz="4" w:space="0" w:color="' + STYLE.tableBorder + '"/>'; };
  var x = '<w:tbl><w:tblPr>' + (heb ? '<w:bidiVisual/>' : '') + '<w:tblW w:w="5000" w:type="pct"/>' +
          '<w:tblBorders>' + b('top') + b('left') + b('bottom') + b('right') + b('insideH') + b('insideV') + '</w:tblBorders>' +
          '<w:tblLayout w:type="autofit"/>' +
          '<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>' +
          '</w:tblPr><w:tblGrid>';
  for (var c = 0; c < width; c++) x += '<w:gridCol w:w="' + colW + '"/>';
  x += '</w:tblGrid>';
  rows.forEach(function (r, ri) {
    x += '<w:tr>' + (ri === 0 ? '<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>');
    for (var k = 0; k < width; k++) {
      var fill = ri === 0 ? (ours ? STYLE.tableHeader : 'D9D9D9') : (ours && ri % 2 === 0 ? STYLE.tableBand : '');
      x += '<w:tc><w:tcPr><w:tcW w:w="' + colW + '" w:type="dxa"/>' +
           (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + '</w:tcPr>' +
           paraXml_(r[k] == null ? '' : r[k], ri === 0 ? 'hcell' : 'cell', ours, heb) + '</w:tc>';
    }
    x += '</w:tr>';
  });
  return x + '</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>';
}

var DATE_ONLY_RE = /^\s*(?:תאריך\s*:?\s*)?\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}\s*$/;

function blocksXml_(blocks, ours) {
  var docHeb = blocks.some(function (bk) {
    return bk.k === 'table' ? bk.rows.some(function (r) { return r.some(function (c) { return HEB_RE.test(String(c)); }); }) : HEB_RE.test(bk.text || '');
  });
  return blocks.map(function (bk, bi) {
    if (bk.k === 'table') return tableXml_(bk.rows, ours);
    // a line with only numbers/dates in a Hebrew document stays right-to-left
    var rtlNoLetters = docHeb && !/[A-Za-z]/.test(bk.text || '');
    if (bk.k === 'title') {
      var x = paraXml_(bk.text, ours ? 'title' : 'h', ours, rtlNoLetters);
      if (ours) x += paraXml_('תאריך: ' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd.MM.yyyy'), 'date', ours);
      return x;
    }
    // the date under our title is already there: skip Gemini's own date line right after the title
    if (ours && bi > 0 && blocks[bi - 1].k === 'title' && bk.k === 'p' && DATE_ONLY_RE.test(bk.text)) return '';
    return paraXml_(bk.text, bk.k, ours, rtlNoLetters);
  }).join('');
}

/* ======================= Word: packages ======================= */

var W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
var XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function newDocxPkg_(blocks) {
  var pkg = emptyPkg_();
  pkg.put('[Content_Types].xml', XML_HEAD +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
    '</Types>');
  pkg.put('_rels/.rels', XML_HEAD +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');
  pkg.put('word/_rels/document.xml.rels', XML_HEAD +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
    '</Relationships>');
  var f = STYLE.font;
  pkg.put('word/styles.xml', XML_HEAD +
    '<w:styles xmlns:w="' + W_NS + '"><w:docDefaults><w:rPrDefault><w:rPr>' +
    '<w:rFonts w:ascii="' + f + '" w:eastAsia="' + f + '" w:hAnsi="' + f + '" w:cs="' + f + '"/>' +
    '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="he-IL" w:eastAsia="en-US" w:bidi="he-IL"/>' +
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>' +
    '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
    '</w:styles>');
  pkg.put('word/settings.xml', XML_HEAD +
    '<w:settings xmlns:w="' + W_NS + '"><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>' +
    '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>');
  pkg.put('word/document.xml', XML_HEAD +
    '<w:document xmlns:w="' + W_NS + '"><w:body>' + blocksXml_(blocks, true) +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/>' +
    '<w:cols w:space="708"/><w:bidi/><w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>');
  return pkg;
}

/** Adds the blocks at the end of an existing .docx, before the document's final section settings. */
function docxAppend_(pkg, blocks) {
  var path = mainPartPath_(pkg, 'word/document.xml');
  var x = pkg.text(path);
  if (!x || x.indexOf('<w:body') < 0) fail_('מבנה קובץ ה-Word לא מוכר, והקובץ לא שונה. נסו לפתוח אותו ב-Word ולשמור שוב.');
  if (!blocks.length) return;
  var end = x.lastIndexOf('</w:body>');
  var at = end;
  var sp = x.lastIndexOf('<w:sectPr', end);
  if (sp >= 0 && x.lastIndexOf('</w:p>', end) < sp && x.lastIndexOf('</w:tbl>', end) < sp &&
      /^<w:sectPr\b[\s\S]*(?:<\/w:sectPr>|\/>)\s*$/.test(x.slice(sp, end))) {
    at = sp;
  }
  pkg.put(path, x.slice(0, at) + blocksXml_(blocks, false) + x.slice(at));
}

function mainPartPath_(pkg, fallback) {
  var rels = pkg.text('_rels/.rels') || '';
  var m = rels.match(/<Relationship\b[^>]*\/officeDocument"[^>]*>/) || rels.match(/<Relationship\b[^>]*officeDocument[^>]*>/);
  if (m) {
    var t = attr_(m[0], 'Target');
    if (t) { t = t.replace(/^\//, ''); if (pkg.has(t)) return t; }
  }
  return fallback;
}

/* ======================= Excel: packages ======================= */

var S_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
var R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function colName_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function colNum_(ref) { var m = String(ref).match(/^([A-Za-z]+)/); if (!m) return 0; var n = 0, s = m[1].toUpperCase(); for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; }
function rowNum_(ref) { var m = String(ref).match(/(\d+)$/); return m ? parseInt(m[1], 10) : 0; }

var NUM_RE = /^-?(?:0|[1-9]\d{0,14})(?:\.\d+)?$/;

function cellXml_(pfx, ref, value, s) {
  var v = String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
  if (v.length > 32000) v = v.slice(0, 32000);
  var sAttr = s ? ' s="' + s + '"' : '';
  if (v === '') return '<' + pfx + 'c r="' + ref + '"' + sAttr + '/>';
  if (NUM_RE.test(v.trim())) return '<' + pfx + 'c r="' + ref + '"' + sAttr + '><' + pfx + 'v>' + v.trim() + '</' + pfx + 'v></' + pfx + 'c>';
  return '<' + pfx + 'c r="' + ref + '"' + sAttr + ' t="inlineStr"><' + pfx + 'is><' + pfx + 't>' +
         esc_(v.trim()) + '</' + pfx + 't></' + pfx + 'is></' + pfx + 'c>';
}

function newXlsxPkg_(header, rows) {
  var pkg = emptyPkg_();
  var width = Math.max(header.length, rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0), 1);
  while (header.length < width) header.push('עמודה ' + (header.length + 1));
  pkg.put('[Content_Types].xml', XML_HEAD +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>');
  pkg.put('_rels/.rels', XML_HEAD +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>');
  pkg.put('xl/_rels/workbook.xml.rels', XML_HEAD +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>');
  pkg.put('xl/workbook.xml', XML_HEAD +
    '<workbook xmlns="' + S_NS + '" xmlns:r="' + R_NS + '"><bookViews><workbookView/></bookViews>' +
    '<sheets><sheet name="גיליון1" sheetId="1" r:id="rId1"/></sheets></workbook>');
  var border = '<left style="thin"><color rgb="FF' + STYLE.xlBorder + '"/></left><right style="thin"><color rgb="FF' + STYLE.xlBorder + '"/></right>' +
               '<top style="thin"><color rgb="FF' + STYLE.xlBorder + '"/></top><bottom style="thin"><color rgb="FF' + STYLE.xlBorder + '"/></bottom><diagonal/>';
  pkg.put('xl/styles.xml', XML_HEAD +
    '<styleSheet xmlns="' + S_NS + '">' +
    '<fonts count="2"><font><sz val="11"/><name val="' + STYLE.xlFont + '"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="' + STYLE.xlFont + '"/><family val="2"/></font></fonts>' +
    '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF' + STYLE.xlHeader + '"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF' + STYLE.xlBand + '"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + border + '</border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1" readingOrder="2"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1" readingOrder="2"/></xf>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');

  var widths = [];
  for (var c = 0; c < width; c++) {
    var len = String(header[c] || '').length;
    rows.forEach(function (r) { len = Math.max(len, Math.min(String(r[c] == null ? '' : r[c]).length, 70)); });
    widths.push(Math.min(Math.max(Math.round(len * 1.15 + 3), 10), 60));
  }
  var cols = widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('');
  var data = '<row r="1" ht="24" customHeight="1">';
  for (var h = 0; h < width; h++) data += cellXml_('', colName_(h + 1) + '1', header[h], 1);
  data += '</row>';
  rows.forEach(function (r, i) {
    var rn = i + 2;
    data += '<row r="' + rn + '">';
    for (var k = 0; k < width; k++) data += cellXml_('', colName_(k + 1) + rn, r[k], rn % 2 === 1 ? 3 : 2);
    data += '</row>';
  });
  var last = rows.length + 1, ref = 'A1:' + colName_(width) + last;
  pkg.put('xl/worksheets/sheet1.xml', XML_HEAD +
    '<worksheet xmlns="' + S_NS + '" xmlns:r="' + R_NS + '"><dimension ref="' + ref + '"/>' +
    '<sheetViews><sheetView rightToLeft="1" tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/><cols>' + cols + '</cols><sheetData>' + data + '</sheetData>' +
    '<autoFilter ref="' + ref + '"/></worksheet>');
  return pkg;
}

/* ----- reading an existing workbook ----- */

function attr_(tag, name) {
  var m = String(tag).match(new RegExp('\\s' + name.replace(':', '\\:') + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')'));
  return m ? decodeXml_(m[2] != null ? m[2] : m[3]) : null;
}
function attrLocal_(tag, local) {
  var m = String(tag).match(new RegExp('\\s(?:[\\w.-]+:)?' + local + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')'));
  return m ? decodeXml_(m[2] != null ? m[2] : m[3]) : null;
}
function decodeXml_(s) {
  return String(s).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, function (all, e) {
    if (e === 'lt') return '<'; if (e === 'gt') return '>'; if (e === 'amp') return '&';
    if (e === 'quot') return '"'; if (e === 'apos') return "'";
    var n = e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return String.fromCharCode(n);
  });
}

function normPath_(base, target) {
  if (target.charAt(0) === '/') return target.slice(1);
  var parts = (base + target).split('/'), out = [];
  parts.forEach(function (p) { if (p === '..') out.pop(); else if (p !== '.' && p !== '') out.push(p); });
  return out.join('/');
}

function relsOf_(pkg, partPath) {
  var dir = partPath.replace(/[^\/]*$/, '');
  var relsPath = dir + '_rels/' + partPath.split('/').pop() + '.rels';
  var x = pkg.text(relsPath) || '', out = {}, re = /<(?:\w+:)?Relationship\b[^>]*>/g, m;
  while ((m = re.exec(x))) {
    if (attr_(m[0], 'TargetMode') === 'External') continue;
    out[attr_(m[0], 'Id')] = { type: attr_(m[0], 'Type') || '', path: normPath_(dir, attr_(m[0], 'Target') || '') };
  }
  return out;
}

function sharedStrings_(pkg, wbPath) {
  var rels = relsOf_(pkg, wbPath), path = null;
  Object.keys(rels).forEach(function (k) { if (/\/sharedStrings$/.test(rels[k].type)) path = rels[k].path; });
  var x = path ? pkg.text(path) : null;
  if (!x) return [];
  var out = [], re = /<(?:\w+:)?si\s*\/>|<(\w+:)?si\b[^>]*>([\s\S]*?)<\/\1?si>/g, m;
  while ((m = re.exec(x))) {
    if (m[2] == null) { out.push(''); continue; }
    var body = m[2].replace(/<(\w+:)?rPh\b[\s\S]*?<\/\1?rPh>/g, '');
    var t = '', tr = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g, tm;
    while ((tm = tr.exec(body))) t += decodeXml_(tm[1]);
    out.push(t);
  }
  return out;
}

function pickSheet_(pkg, wbPath, wanted) {
  var wb = pkg.text(wbPath) || '';
  var rels = relsOf_(pkg, wbPath), list = [], re = /<(?:\w+:)?sheet\b[^>]*>/g, m;
  while ((m = re.exec(wb))) {
    var rid = attrLocal_(m[0], 'id'), rel = rels[rid];
    if (!rel || !/\/worksheet$/.test(rel.type)) continue;
    list.push({ name: attr_(m[0], 'name') || '', hidden: /hidden/.test(attr_(m[0], 'state') || ''), path: rel.path });
  }
  if (!list.length) fail_('לא נמצא גיליון בקובץ ה-Excel, והקובץ לא שונה.');
  if (wanted) {
    var w = normKey_(wanted);
    for (var i = 0; i < list.length; i++) if (normKey_(list[i].name) === w) return list[i];
    fail_('לא נמצא בקובץ גיליון בשם "' + wanted + '". הגיליונות בקובץ: ' + list.map(function (s) { return s.name; }).join(', ') + '.');
  }
  for (var j = 0; j < list.length; j++) if (!list[j].hidden) return list[j];
  return list[0];
}

function sheetModel_(x, shared) {
  var pfx = (x.match(/<(\w+:)?worksheet\b/) || [])[1] || '';
  var openRe = new RegExp('<' + pfx + 'sheetData\\b[^>]*?(/?)>');
  var om = x.match(openRe);
  if (!om) fail_('מבנה הגיליון לא מוכר, והקובץ לא שונה.');
  var start = om.index, innerStart = start + om[0].length, end, inner;
  if (om[1] === '/') { end = innerStart; inner = ''; }
  else {
    var close = '</' + pfx + 'sheetData>';
    var ci = x.indexOf(close, innerStart);
    if (ci < 0) fail_('מבנה הגיליון לא מוכר, והקובץ לא שונה.');
    inner = x.slice(innerStart, ci); end = ci + close.length;
  }
  var rows = [], rowRe = new RegExp('<' + pfx + 'row\\b[^>]*?(?:/>|>[\\s\\S]*?</' + pfx + 'row>)', 'g'), rm, prevRow = 0;
  var cellRe = new RegExp('<' + pfx + 'c\\b[^>]*?(?:/>|>[\\s\\S]*?</' + pfx + 'c>)', 'g');
  var vRe = new RegExp('<' + pfx + 'v>([\\s\\S]*?)</' + pfx + 'v>');
  var tRe = new RegExp('<' + pfx + 't\\b[^>]*>([\\s\\S]*?)</' + pfx + 't>', 'g');
  var fRe = new RegExp('<' + pfx + 'f\\b');
  while ((rm = rowRe.exec(inner))) {
    var raw = rm[0], open = raw.match(/^<[^>]*>/)[0];
    var idx = parseInt(attr_(open, 'r'), 10) || (prevRow + 1);
    prevRow = idx;
    var cells = [], cm, prevCol = 0, body = /\/>$/.test(open) ? '' : raw.slice(open.length);
    cellRe.lastIndex = 0;
    while ((cm = cellRe.exec(body))) {
      var c = cm[0], copen = c.match(/^<[^>]*>/)[0], ref = attr_(copen, 'r');
      var col = ref ? colNum_(ref) : prevCol + 1;
      prevCol = col;
      var type = attr_(copen, 't'), text = '', vm = c.match(vRe);
      if (type === 's') text = vm ? (shared[parseInt(vm[1], 10)] || '') : '';
      else if (type === 'inlineStr') { var tm, acc = ''; tRe.lastIndex = 0; while ((tm = tRe.exec(c))) acc += decodeXml_(tm[1]); text = acc; }
      else text = vm ? decodeXml_(vm[1]) : '';
      cells.push({ col: col, raw: ref ? c : c.replace(/^<(\w+:)?c\b/, '<$1c r="' + colName_(col) + idx + '"'), text: text, s: attr_(copen, 's'), f: fRe.test(c) });
    }
    rows.push({ idx: idx, raw: raw, open: open, cells: cells });
  }
  return { pfx: pfx, start: start, end: end, rows: rows };
}

function headerOf_(rows) {
  var first = rows.filter(function (r) { return r.idx <= 30; });
  var count = function (r) { return r.cells.filter(function (c) { return String(c.text).trim(); }).length; };
  var k = first.reduce(function (m, r) { return Math.max(m, count(r)); }, 0);
  if (!k) return null;
  var need = Math.max(1, Math.ceil(k * 0.6));
  for (var i = 0; i < first.length; i++) if (count(first[i]) >= need) return first[i];
  return null;
}

function xlsxRowCount_(pkg) {
  var wbPath = mainPartPath_(pkg, 'xl/workbook.xml');
  var sh = pickSheet_(pkg, wbPath, '');
  var model = sheetModel_(pkg.text(sh.path), sharedStrings_(pkg, wbPath));
  return model.rows.filter(function (r) { return r.cells.some(function (c) { return String(c.text).trim(); }); }).length;
}

/** Adds rows after the last row of the sheet, matching columns by their names. Keeps all existing formatting. */
function xlsxAppend_(pkg, text, sheetName) {
  var wbPath = mainPartPath_(pkg, 'xl/workbook.xml');
  if (!pkg.text(wbPath)) fail_('מבנה קובץ ה-Excel לא מוכר, והקובץ לא שונה.');
  var sh = pickSheet_(pkg, wbPath, sheetName);
  var x = pkg.text(sh.path);
  if (!x) fail_('מבנה קובץ ה-Excel לא מוכר, והקובץ לא שונה.');
  var model = sheetModel_(x, sharedStrings_(pkg, wbPath)), pfx = model.pfx;

  var hRow = headerOf_(model.rows);
  var headerRow = hRow ? hRow.idx : 0;
  var heads = hRow ? hRow.cells.filter(function (c) { return String(c.text).trim(); })
                         .map(function (c) { return { col: c.col, name: String(c.text).trim(), s: c.s }; })
                         .sort(function (a, b) { return a.col - b.col; }) : [];
  var rec = parseRecords_(text, heads.map(function (h) { return h.name; }), '');
  if (!rec.rows.length) return { added: 0, unchanged: true };

  var lastData = model.rows.reduce(function (m, r) {
    return r.cells.some(function (c) { return String(c.text).trim() || c.f; }) ? Math.max(m, r.idx) : m;
  }, 0);

  // empty sheet: write the header the text brought (or nothing, and fill columns in order)
  var byIdx = {};
  model.rows.forEach(function (r) { byIdx[r.idx] = r; });
  var edits = {};   // row idx -> { col: cellXml }
  var put = function (rowIdx, col, xml) { (edits[rowIdx] = edits[rowIdx] || {})[col] = xml; };
  var styleAt = function (rowIdx, col) {
    if (edits[rowIdx] && edits[rowIdx]['s' + col] != null) return edits[rowIdx]['s' + col];
    var r = byIdx[rowIdx];
    if (r) for (var i = 0; i < r.cells.length; i++) if (r.cells[i].col === col) return r.cells[i].s;
    return null;
  };
  // a column the row above never had (a new column): borrow the look of the nearest cell in that row
  var nearStyle = function (rowIdx, col) {
    var r = byIdx[rowIdx], best = null, dist = 1e9;
    if (r) r.cells.forEach(function (c) { if (c.s != null && Math.abs(c.col - col) < dist) { dist = Math.abs(c.col - col); best = c.s; } });
    if (best == null && edits[rowIdx]) Object.keys(edits[rowIdx]).forEach(function (k) {
      if (k.charAt(0) === 's' && edits[rowIdx][k] != null && Math.abs(parseInt(k.slice(1), 10) - col) < dist) {
        dist = Math.abs(parseInt(k.slice(1), 10) - col); best = edits[rowIdx][k];
      }
    });
    return best;
  };

  if (!heads.length && rec.header) {
    headerRow = Math.max(lastData, 0) + 1;
    rec.header.forEach(function (name, i) { heads.push({ col: i + 1, name: name, s: null }); put(headerRow, i + 1, cellXml_(pfx, colName_(i + 1) + headerRow, name, null)); });
    lastData = headerRow;
  }

  var findCol = function (key) {
    var i = matchHead_(key, heads.map(function (h) { return h.name; }));
    return i >= 0 ? heads[i].col : 0;
  };
  var maxHeadCol = heads.reduce(function (m, h) { return Math.max(m, h.col); }, 0);
  var addedHeads = [];
  var newHead = function (name) {
    var col = Math.max(maxHeadCol, 0) + 1;
    maxHeadCol = col;
    var hs = heads.length ? heads[heads.length - 1].s : null;
    heads.push({ col: col, name: name, s: hs });
    addedHeads.push({ col: col, name: name });
    if (headerRow) put(headerRow, col, cellXml_(pfx, colName_(col) + headerRow, name, hs));
    return col;
  };

  var startRow = Math.max(lastData, headerRow) + 1, maxCol = 0;
  rec.rows.forEach(function (r, i) {
    var rowIdx = startRow + i, vals = {};
    if (r.pos) {
      var cols = heads.map(function (h) { return h.col; });
      r.pos.forEach(function (v, k) {
        var col = k < cols.length ? cols[k] : (cols.length ? cols[cols.length - 1] : 0) + (k - cols.length + 1);
        vals[col] = v;
      });
    } else {
      var rkeys = Object.keys(r.map);
      var at = assignCols_(rkeys, heads.map(function (h) { return h.name; }));
      rkeys.forEach(function (key, ki) {
        var col = at[ki] >= 0 ? heads[at[ki]].col : 0;
        if (!col || vals.hasOwnProperty(col)) col = newHead(key);
        vals[col] = r.map[key];
      });
    }
    Object.keys(vals).forEach(function (cs) {
      var col = parseInt(cs, 10);
      var s = styleAt(rowIdx, col);
      if (s == null && rowIdx - 2 > headerRow) s = styleAt(rowIdx - 2, col);
      if (s == null && rowIdx - 1 > headerRow) s = styleAt(rowIdx - 1, col);
      if (s == null && rowIdx - 2 > headerRow) s = nearStyle(rowIdx - 2, col);
      if (s == null && rowIdx - 1 > headerRow) s = nearStyle(rowIdx - 1, col);
      put(rowIdx, col, cellXml_(pfx, colName_(col) + rowIdx, vals[col], s));
      edits[rowIdx]['s' + col] = s;
      maxCol = Math.max(maxCol, col);
    });
  });
  var lastRow = startRow + rec.rows.length - 1;

  // rebuild sheetData
  var allIdx = {};
  model.rows.forEach(function (r) { allIdx[r.idx] = true; });
  Object.keys(edits).forEach(function (k) { allIdx[k] = true; });
  var order = Object.keys(allIdx).map(Number).sort(function (a, b) { return a - b; });
  var out = '';
  order.forEach(function (idx) {
    var r = byIdx[idx], ed = edits[idx];
    if (!ed) { out += r.raw; return; }
    var cells = {};
    if (r) r.cells.forEach(function (c) { cells[c.col] = c.raw; });
    Object.keys(ed).forEach(function (k) { if (k.charAt(0) !== 's') cells[k] = ed[k]; });
    var open = r ? r.open.replace(/\s+spans\s*=\s*"[^"]*"/, '').replace(/\s*\/>$/, '>') : '<' + pfx + 'row r="' + idx + '">';
    if (r && !attr_(open, 'r')) open = open.replace(/^<(\w+:)?row\b/, '<$1row r="' + idx + '"');
    out += open + Object.keys(cells).map(Number).sort(function (a, b) { return a - b; })
                    .map(function (c) { return cells[c]; }).join('') + '</' + pfx + 'row>';
  });
  x = x.slice(0, model.start) + '<' + pfx + 'sheetData>' + out + '</' + pfx + 'sheetData>' + x.slice(model.end);

  // dimension
  var lastCol = Math.max(maxCol, maxHeadCol);
  x = x.replace(new RegExp('<' + pfx + 'dimension\\b[^>]*>'), function (tag) {
    var ref = attr_(tag, 'ref') || 'A1';
    var p = ref.split(':'), a = p[0], b = p[1] || p[0];
    var nb = colName_(Math.max(colNum_(b), lastCol, 1)) + Math.max(rowNum_(b), lastRow);
    return tag.replace(/ref\s*=\s*"[^"]*"/, 'ref="' + a + ':' + nb + '"');
  });

  // filter on the table header: grow it to cover the new rows
  x = x.replace(new RegExp('<' + pfx + 'autoFilter\\b[^>]*>'), function (tag) {
    var ref = attr_(tag, 'ref'); if (!ref) return tag;
    var p = ref.split(':'); if (!p[1] || rowNum_(p[0]) !== headerRow) return tag;
    var nb = colName_(Math.max(colNum_(p[1]), colNum_(p[1]) + 1 === (addedHeads[0] || {}).col ? lastCol : colNum_(p[1]))) + Math.max(rowNum_(p[1]), lastRow);
    return tag.replace(/ref\s*=\s*"[^"]*"/, 'ref="' + p[0] + ':' + nb + '"');
  });
  pkg.put(sh.path, x);

  // Excel tables (Insert > Table) on this sheet: grow them too
  var srels = relsOf_(pkg, sh.path);
  Object.keys(srels).forEach(function (id) {
    if (!/\/table$/.test(srels[id].type)) return;
    var tp = srels[id].path, tx = pkg.text(tp);
    if (!tx) return;
    var tag = (tx.match(/<(?:\w+:)?table\b[^>]*>/) || [])[0];
    if (!tag) return;
    var ref = attr_(tag, 'ref'); if (!ref || parseInt(attr_(tag, 'totalsRowCount') || '0', 10) > 0) return;
    var p = ref.split(':'); if (!p[1] || rowNum_(p[0]) !== headerRow) return;
    var endCol = colNum_(p[1]), grow = addedHeads.filter(function (h) { return h.col > endCol; });
    if (grow.length && grow[0].col !== endCol + 1) grow = [];
    var newEnd = colName_(grow.length ? grow[grow.length - 1].col : endCol) + Math.max(rowNum_(p[1]), lastRow);
    var nref = p[0] + ':' + newEnd;
    tx = tx.replace(/(<(?:\w+:)?table\b[^>]*?\sref\s*=\s*")[^"]*"/, '$1' + nref + '"');
    tx = tx.replace(/(<(?:\w+:)?autoFilter\b[^>]*?\sref\s*=\s*")[^"]*"/, '$1' + nref + '"');
    if (grow.length) {
      var ids = [], idRe = /<(?:\w+:)?tableColumn\b[^>]*\sid\s*=\s*"(\d+)"/g, im;
      while ((im = idRe.exec(tx))) ids.push(parseInt(im[1], 10));
      var next = ids.reduce(function (m, v) { return Math.max(m, v); }, 0) + 1;
      var tpfx = (tx.match(/<(\w+:)?tableColumns\b/) || [])[1] || '';
      var add = grow.map(function (h, k) { return '<' + tpfx + 'tableColumn id="' + (next + k) + '" name="' + esc_(h.name) + '"/>'; }).join('');
      tx = tx.replace(new RegExp('</' + tpfx + 'tableColumns>'), add + '</' + tpfx + 'tableColumns>');
      tx = tx.replace(/(<(?:\w+:)?tableColumns\b[^>]*\scount\s*=\s*")(\d+)"/, function (all, a, n) { return a + (parseInt(n, 10) + grow.length) + '"'; });
    }
    pkg.put(tp, tx);
  });
  return { added: rec.rows.length };
}

/* ======================= Google Sheet / Google Doc targets ======================= */

function appendToGoogleSheet_(id, text, sheetName) {
  var ss = SpreadsheetApp.openById(id);
  var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
  if (!sheet) fail_('לא נמצא גיליון בשם "' + sheetName + '".');
  var lastRow = sheet.getLastRow(), lastCol = Math.max(sheet.getLastColumn(), 1);
  var top = lastRow ? sheet.getRange(1, 1, Math.min(lastRow, 30), lastCol).getDisplayValues() : [];
  var k = top.reduce(function (m, r) { return Math.max(m, r.filter(String).length); }, 0), hIdx = -1;
  for (var i = 0; i < top.length && k; i++) if (top[i].filter(String).length >= Math.max(1, Math.ceil(k * 0.6))) { hIdx = i; break; }
  var heads = hIdx >= 0 ? top[hIdx] : [];
  var rec = parseRecords_(text, heads.filter(String));
  if (!rec.rows.length) return 0;
  if (hIdx < 0 && rec.header) { heads = rec.header; sheet.getRange(lastRow + 1, 1, 1, heads.length).setValues([heads]); lastRow++; }
  var findCol = function (key) { return matchHead_(key, heads); };
  var matrix = rec.rows.map(function (r) {
    var row = [];
    if (r.pos) row = r.pos.slice();
    else {
      var rkeys = Object.keys(r.map), at = assignCols_(rkeys, heads);
      rkeys.forEach(function (key, ki) {
        var c = at[ki];
        if (c < 0) { heads.push(key); c = heads.length - 1; sheet.getRange(hIdx + 1 || 1, c + 1).setValue(key); }
        row[c] = r.map[key];
      });
    }
    return row;
  });
  var width = Math.max(heads.length, matrix.reduce(function (m, r) { return Math.max(m, r.length); }, 0), 1);
  var data = matrix.map(function (r) {
    var out = [];
    for (var c = 0; c < width; c++) {
      var v = r[c] == null ? '' : String(r[c]);
      out.push(/^0\d|^\+|^\d{16,}/.test(v.trim()) ? "'" + v : v);   // keep leading zeros (ID, phone)
    }
    return out;
  });
  var start = lastRow + 1;
  sheet.getRange(start, 1, data.length, width).setValues(data);
  if (lastRow > Math.max(hIdx + 1, 0)) sheet.getRange(lastRow, 1, 1, width).copyFormatToRange(sheet, 1, width, start, start + data.length - 1);
  return data.length;
}

// Google Doc target (used only when the link is a Google Doc).
function bodyPara_(p) {
  p.setLeftToRight(false);
  return p;
}

function writeRich_(body, text, isNewDoc) {
  parseBlocks_(text, isNewDoc).forEach(function (b) {
    if (b.k === 'table') {
      var width = b.rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
      var cells = b.rows.map(function (r) { var c = r.slice(); while (c.length < width) c.push(''); return c.reverse(); });
      var t = body.appendTable(cells);
      for (var c = 0; c < t.getRow(0).getNumCells(); c++) t.getRow(0).getCell(c).editAsText().setBold(true);
      return;
    }
    var p = bodyPara_(body.appendParagraph(String(b.text).replace(/\*\*/g, '')));
    if (b.k === 'h' || b.k === 'title') p.editAsText().setBold(true);
  });
}

/* ======================= Drive ======================= */

// msg = what the lawyer sees in Studio (Hebrew). retry = a temporary Google problem: Studio runs the step again by itself.
function fail_(msg, retry) { var e = new Error(msg); e.userMsg = true; e.retry = !!retry; throw e; }

/** Every Studio step runs through here: an error becomes a clear Hebrew message in Studio, never "Something went wrong". */
function safeRun_(fn, e) {
  try {
    return fn(e);
  } catch (err) {
    console.log('step error: ' + (err && err.stack ? err.stack : err));
    var known = err && err.userMsg;
    var retry = known ? err.retry : true;
    var msg = known ? err.message
      : 'משהו השתבש אצל Google בזמן העבודה על הקובץ, והקובץ נשאר כמו שהיה. Studio ינסה שוב לבד.';
    var action = AddOnsResponseService.newReturnElementErrorAction()
      .setErrorLog(AddOnsResponseService.newWorkflowTextFormat().addTextFormatElement(
        AddOnsResponseService.newTextFormatElement().setText(msg)))
      .setErrorActionability(retry ? AddOnsResponseService.ErrorActionability.NOT_ACTIONABLE
                                   : AddOnsResponseService.ErrorActionability.ACTIONABLE)
      .setErrorRetryability(retry ? AddOnsResponseService.ErrorRetryability.RETRYABLE
                                  : AddOnsResponseService.ErrorRetryability.NOT_RETRYABLE);
    return AddOnsResponseService.newRenderActionBuilder()
      .setHostAppAction(AddOnsResponseService.newHostAppAction().setWorkflowAction(action))
      .build();
  }
}

function requireLink_(link, kind) {
  var m = String(link || '').match(/[-\w]{25,}/);
  if (!m) fail_('לא התקבל קישור לקובץ ה-' + kind + '. בהגדרות השלב מדביקים קישור לקובץ מ-Drive, או מוסיפים משתנה של קישור.');
  return m[0];
}

function fileId_(link) {
  var m = String(link).match(/[-\w]{25,}/);
  if (!m) fail_('לא נמצא מזהה קובץ בקישור.');
  return m[0];
}

function fileMeta_(id) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id +
    '?fields=id,name,mimeType,md5Checksum,trashed,capabilities(canEdit)&supportsAllDrives=true',
    { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  if (r.getResponseCode() === 404) fail_('לא מצאתי את הקובץ שבקישור. אולי הוא נמחק, או שאין לחשבון הזה גישה אליו.');
  if (r.getResponseCode() >= 300) fail_('Google Drive לא החזיר את פרטי הקובץ כרגע. Studio ינסה שוב לבד.', true);
  return JSON.parse(r.getContentText());
}

function editableMeta_(id) {
  var meta = fileMeta_(id);
  if (meta.trashed) fail_('הקובץ "' + meta.name + '" נמצא באשפה. משחזרים אותו ב-Drive ומריצים שוב.');
  if (meta.capabilities && meta.capabilities.canEdit === false) fail_('אין לחשבון הזה הרשאת עריכה לקובץ "' + meta.name + '".');
  return meta;
}

function checkType_(meta, mime, kind, oldRe) {
  if (meta.mimeType === mime || (kind === 'Word' ? /\.docx$/i : /\.xlsx$/i).test(meta.name)) return;
  if (oldRe.test(meta.name)) fail_('הקובץ "' + meta.name + '" שמור בפורמט ישן. פותחים אותו ב-' + kind + ', שומרים בשם בפורמט ' +
                                    (kind === 'Word' ? 'docx' : 'xlsx') + ', ומעדכנים את הקישור.');
  fail_('הקישור מוביל לקובץ "' + meta.name + '", שהוא לא קובץ ' + kind + '. בהגדרות השלב מדביקים קישור לקובץ ' + kind + '.');
}

function download_(id) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media&supportsAllDrives=true',
    { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  if (r.getResponseCode() >= 300) fail_('לא הצלחתי לקרוא את הקובץ מ-Drive כרגע. Studio ינסה שוב לבד.', true);
  return r.getBlob();
}

function overwrite_(id, blob, mime) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files/' + id + '?uploadType=media&supportsAllDrives=true',
    { method: 'patch', muteHttpExceptions: true, contentType: mime, payload: blob.getBytes(),
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  if (r.getResponseCode() >= 300) fail_('Google Drive לא שמר את הקובץ כרגע, והקובץ נשאר כמו שהיה. Studio ינסה שוב לבד.', true);
}

/** Read - change - check - save, one run at a time; if someone saved the file meanwhile, start over. */
function updateOfficeFile_(id, transform) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) fail_('הקובץ מתעדכן כרגע משלב אחר, והוא לא שונה. Studio ינסה שוב לבד.', true);
  try {
    for (var attempt = 0; attempt < 3; attempt++) {
      var meta = fileMeta_(id);
      var data = download_(id), pkg;
      try { pkg = pkgFromBlob_(data); }
      catch (e) { fail_('הקובץ "' + meta.name + '" לא נפתח. ייתכן שהוא פגום או מוגן בסיסמה, והוא לא שונה.'); }
      var res = transform(pkg) || {};
      if (res.unchanged) return res;
      checkPkg_(pkg);
      var now = fileMeta_(id);
      if (now.md5Checksum && meta.md5Checksum && now.md5Checksum !== meta.md5Checksum) continue;
      overwrite_(id, pkgToBlob_(pkg, meta.name, meta.mimeType), meta.mimeType);
      return res;
    }
    fail_('הקובץ השתנה בזמן העדכון, ולכן הוא לא שונה. Studio ינסה שוב לבד.', true);
  } finally { lock.releaseLock(); }
}

function targetFolder_(v) {
  var m = String(v || '').match(/[-\w]{25,}/);
  if (!m) return DriveApp.getRootFolder();
  try { var f = DriveApp.getFolderById(m[0]); f.getName(); return f; }
  catch (e) { fail_('לא הצלחתי לפתוח את התיקייה שנבחרה. בוחרים אותה שוב בהגדרות השלב.'); }
}

function cleanFileName_(s) {
  // a file name from a variable keeps its own extension ("נסח.pdf"); the new file gets only .docx / .xlsx
  var n = String(s).trim().replace(/\.(docx?|docm|xlsx?|xlsm|csv|pdf|txt|rtf|odt|ods|pptx?|png|jpe?g|gif|heic|tiff?|eml|msg|zip)$/i, '').replace(/[\\\/:*?"<>|\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
  return (n || 'מסמך').slice(0, 120);
}

function uniqueName_(folder, base, ext) {
  var name = base + '.' + ext;
  if (folder.getFilesByName(name).hasNext()) {          // a weekly report gets the date, not "(2)"
    base = base + ' - ' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd.MM.yyyy');
    name = base + '.' + ext;
  }
  for (var i = 2; folder.getFilesByName(name).hasNext() && i < 1000; i++) name = base + ' (' + i + ').' + ext;
  return name;
}

function viewLink_(id) { return 'https://drive.google.com/file/d/' + id + '/view'; }

/* ======================= zip packages ======================= */

function emptyPkg_() { return makePkg_([], {}); }

function pkgFromBlob_(blob) {
  var parts = Utilities.unzip(blob.setContentType('application/zip'));
  var names = [], blobs = {};
  parts.forEach(function (b) { names.push(b.getName()); blobs[b.getName()] = b; });
  return makePkg_(names, blobs);
}

function makePkg_(names, blobs) {
  var texts = {}, changed = {};
  return {
    names: names,
    has: function (n) { return names.indexOf(n) >= 0; },
    text: function (n) {
      if (texts.hasOwnProperty(n)) return texts[n];
      if (!blobs[n]) return null;
      return (texts[n] = blobs[n].getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    },
    put: function (n, s) { if (names.indexOf(n) < 0) names.push(n); texts[n] = s; changed[n] = true; },
    changed: function () { return Object.keys(changed); },
    blob: function (n) {
      if (changed[n]) return Utilities.newBlob(Utilities.newBlob(texts[n]).getBytes(), 'application/xml', n);
      return blobs[n];
    }
  };
}

function checkPkg_(pkg) {
  pkg.changed().forEach(function (n) {
    try { XmlService.parse(pkg.text(n)); }
    catch (e) { fail_('נמצאה בעיה בתוכן לפני השמירה, ולכן הקובץ לא שונה (' + n + ').'); }
  });
}

function pkgToBlob_(pkg, name, mime) {
  checkPkg_(pkg);
  var list = pkg.names.map(function (n) { return pkg.blob(n); });
  return Utilities.zip(list, name).setContentType(mime);
}

/* ======================= Studio plumbing ======================= */

function input_(e, key) {
  var i = e && e.workflow && e.workflow.actionInvocation && e.workflow.actionInvocation.inputs[key];
  if (!i) return '';
  var v = (i.stringValues || [])[0];
  return v == null ? '' : String(v);
}

function output_(link, message) {
  lastLink_ = link;
  var action = AddOnsResponseService.newReturnOutputVariablesAction()
    .addVariableData('fileLink', AddOnsResponseService.newVariableData().addStringValue(link))
    .setLog(AddOnsResponseService.newWorkflowTextFormat().addTextFormatElement(
      AddOnsResponseService.newTextFormatElement().setText(message)));
  return AddOnsResponseService.newRenderActionBuilder()
    .setHostAppAction(AddOnsResponseService.newHostAppAction().setWorkflowAction(action))
    .build();
}

function fakeEvent_(inputs) {
  var e = { workflow: { actionInvocation: { inputs: {} } } };
  Object.keys(inputs).forEach(function (k) { e.workflow.actionInvocation.inputs[k] = { stringValues: [inputs[k]] }; });
  return e;
}
