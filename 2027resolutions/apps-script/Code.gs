/**
 * 2027 resolutions quiz: Google Apps Script backend.
 *
 * Saves anonymous answers from cammac.me/2027resolutions into this Google Sheet,
 * and tells the page how often each trait has been shown so it can balance groups.
 *
 * SETUP (once)
 *  1. Create a new Google Sheet.
 *  2. In the Sheet: Extensions > Apps Script. Replace the starter code with this
 *     whole file and save.
 *  3. In the function menu at the top pick "setup", click Run and approve the
 *     permissions prompt. The execution log then shows your private
 *     self-assessment link.
 *  4. Deploy > New deployment > Select type: Web app.
 *       Execute as: Me
 *       Who has access: Anyone
 *     Deploy, then copy the Web app URL (it ends in /exec). It goes into ENDPOINT
 *     in 2027resolutions/index.html.
 *  If you change this code later: Deploy > Manage deployments > Edit (pencil) >
 *  Version: New version > Deploy. That keeps the same URL.
 *
 * ANONYMITY
 *  - No names, emails, IP addresses or timestamps are stored. With access set to
 *    "Anyone", Google doesn't give this script the visitor's identity, and the
 *    script never sees their IP address.
 *  - Each response waits in Script Properties until BATCH_SIZE have arrived; then
 *    the batch is written in one go with its rows shuffled. Neither row order nor
 *    the Sheet's version history shows when any one person answered.
 *  - Comments go to their own tab, shuffled, with no link to anyone's picks.
 *  - When you stop collecting, the last few responses (fewer than BATCH_SIZE)
 *    are still waiting. Add them with the Sheet menu "2027 quiz > Add waiting
 *    responses now". Do it at the end, not right after a friend says they answered.
 *
 * RESULTS
 *  The Results tab scores each trait as (times picked Most - times picked Least)
 *  divided by times shown, from -1 to 1. Strengths are only ever compared with
 *  strengths and flaws with flaws, so each score ranks a trait within its own kind.
 *  Scores stay blank until 5 responses are in.
 */

var BATCH_SIZE = 3;
var MIN_RESPONSES = 5;
var QUESTIONS = 10;
var GROUP_SIZE = 4;
var MAX_COMMENT = 2000;
var PENDING_PREFIX = 'PENDING_';
var SELF_LINK = 'https://www.cammac.me/2027resolutions/?self=';

// Must match the trait names in 2027resolutions/quiz.js.
var POSITIVE = [
  'Honest', 'Reliable', 'Kind', 'Generous', 'Patient', 'Good listener', 'Humble',
  'Open-minded', 'Considerate', 'Loyal', 'Forgiving', 'Appreciative', 'Tactful',
  'Approachable', 'Calm', 'Optimistic', 'Warm', 'Curious', 'Self-aware', 'Present',
  'Playful', 'Courageous', 'Self-disciplined', 'Respectful'
];
var NEGATIVE = [
  'Arrogant', 'Judgmental', 'Self-centered', 'Stubborn', 'Defensive', 'Dismissive',
  'Impatient', 'Controlling', 'Argumentative', 'Insensitive', 'Distracted',
  'Talks over people'
];
var TRAITS = POSITIVE.concat(NEGATIVE);

// Each flaw beside its closest strength, for the Mirrors section of Results.
// A flaw that ranks high while its mirror ranks low is two signals agreeing.
var MIRRORS = [
  ['Arrogant', 'Humble'],
  ['Impatient', 'Patient'],
  ['Stubborn', 'Open-minded'],
  ['Distracted', 'Present'],
  ['Talks over people', 'Good listener'],
  ['Dismissive', 'Respectful'],
  ['Insensitive', 'Tactful'],
  ['Self-centered', 'Considerate'],
  ['Judgmental', 'Open-minded'],
  ['Defensive', 'Self-aware'],
  ['Controlling', ''],
  ['Argumentative', '']
];

var RESPONSE_HEADERS = ['Shown 1', 'Shown 2', 'Shown 3', 'Shown 4', 'Most', 'Least'];

/** Run once from the editor. Safe to run again: it keeps existing answers. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', ss.getId());
  if (!props.getProperty('SELF_TOKEN')) {
    props.setProperty('SELF_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  }
  if (!props.getProperty('COUNTS')) {
    props.setProperty('COUNTS', JSON.stringify(readCounts_()));
  }

  ensureSheet_(ss, 'Responses', RESPONSE_HEADERS);
  ensureSheet_(ss, 'Comments', ['Comment']);
  ensureSheet_(ss, 'Self', RESPONSE_HEADERS.concat(['Comment']));
  buildResults_(ss);

  var starter = ss.getSheetByName('Sheet1');
  if (starter && starter.getLastRow() === 0 && ss.getSheets().length > 1) {
    ss.deleteSheet(starter);
  }

  Logger.log('Setup done. Your private self-assessment link: ' +
    SELF_LINK + props.getProperty('SELF_TOKEN'));
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('2027 quiz')
    .addItem('Add waiting responses now', 'flushNow')
    .addToUi();
}

function flushNow() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var added;
  try {
    added = flush_(PropertiesService.getScriptProperties());
  } finally {
    lock.releaseLock();
  }
  var message = added + ' waiting response(s) added to the Responses tab.';
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (e) {
    Logger.log(message); // run from the editor, where there is no Sheet UI
  }
}

/** Public: how many times each trait has been shown to friends so far. */
function doGet() {
  return json_({ ok: true, counts: readCounts_() });
}

/** Public: one completed quiz. */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Unreadable request' });
  }
  var answer = validate_(data);
  if (typeof answer === 'string') return json_({ ok: false, error: answer });

  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (data.self) {
      if (data.self !== props.getProperty('SELF_TOKEN')) {
        return json_({ ok: false, error: 'Unknown self-assessment link' });
      }
      writeSelf_(answer);
      return json_({ ok: true });
    }

    var counts = readCounts_();
    answer.groups.forEach(function (g) {
      g.shown.forEach(function (t) { counts[t] += 1; });
    });
    props.setProperty('COUNTS', JSON.stringify(counts));
    props.setProperty(PENDING_PREFIX + Utilities.getUuid(), JSON.stringify(answer));

    if (pendingKeys_(props).length >= BATCH_SIZE) {
      try {
        flush_(props);
      } catch (err) {
        // The answer is saved and waiting; the next submission retries the write.
      }
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}

/** Returns a clean copy of the answer, or an error message string. */
function validate_(data) {
  if (!data || !Array.isArray(data.groups) || data.groups.length !== QUESTIONS) {
    return 'Expected ' + QUESTIONS + ' answers';
  }
  var groups = [];
  for (var i = 0; i < data.groups.length; i++) {
    var g = data.groups[i];
    var label = 'Question ' + (i + 1) + ': ';
    if (!g || !Array.isArray(g.shown) || g.shown.length !== GROUP_SIZE) {
      return label + 'expected ' + GROUP_SIZE + ' traits';
    }
    for (var j = 0; j < g.shown.length; j++) {
      var t = g.shown[j];
      if (typeof t !== 'string' || TRAITS.indexOf(t) < 0 || g.shown.indexOf(t) !== j) {
        return label + 'unknown or repeated trait';
      }
    }
    var negatives = g.shown.filter(function (t) { return NEGATIVE.indexOf(t) >= 0; }).length;
    if (negatives !== 0 && negatives !== GROUP_SIZE) {
      return label + 'a group must be all strengths or all flaws';
    }
    if (g.shown.indexOf(g.most) < 0 || g.shown.indexOf(g.least) < 0 || g.most === g.least) {
      return label + 'Most and Least must be two different traits from the group';
    }
    groups.push({ shown: g.shown.slice(), most: g.most, least: g.least });
  }
  var comment = typeof data.comment === 'string' ? data.comment.trim().slice(0, MAX_COMMENT) : '';
  return { groups: groups, comment: comment };
}

/** Writes every waiting response to the Sheet, rows and comments shuffled. */
function flush_(props) {
  var keys = pendingKeys_(props);
  if (!keys.length) return 0;
  var stored = props.getProperties();
  var rows = [];
  var comments = [];
  keys.forEach(function (k) {
    var answer = JSON.parse(stored[k]);
    answer.groups.forEach(function (g) {
      rows.push(g.shown.concat([g.most, g.least]));
    });
    if (answer.comment) comments.push([asText_(answer.comment)]);
  });
  shuffle_(rows);
  shuffle_(comments);

  var ss = spreadsheet_();
  appendRows_(ss.getSheetByName('Responses'), rows);
  appendRows_(ss.getSheetByName('Comments'), comments);
  keys.forEach(function (k) { props.deleteProperty(k); });
  return keys.length;
}

function writeSelf_(answer) {
  var rows = answer.groups.map(function (g) {
    return g.shown.concat([g.most, g.least, '']);
  });
  if (answer.comment) rows[0][6] = asText_(answer.comment);
  appendRows_(spreadsheet_().getSheetByName('Self'), rows);
}

function buildResults_(ss) {
  var sh = ss.getSheetByName('Results') || ss.insertSheet('Results', 0);
  sh.clear();
  var n = TRAITS.length;
  var first = 5;
  var last = first + n - 1;
  var table = 'A' + first + ':H' + last;
  var types = 'B' + first + ':B' + last;
  var gate = '$B$1<' + MIN_RESPONSES;

  sh.getRange('A1:B1').setValues([['Responses', '=COUNTA(Responses!E2:E)/' + QUESTIONS]]);
  sh.getRange('A2').setValue('Scores fill in once ' + MIN_RESPONSES + ' responses are in. ' +
    'Score = (Most - Least) / Shown, from -1 to 1. Low on a positive trait = weak strength; ' +
    'high on a negative trait = flaw. Mirrors (below the table) pair each flaw with its ' +
    'closest strength: a high flaw score next to a low strength score is two signals agreeing.');

  sh.getRange(4, 1, 1, 8).setValues([[
    'Trait', 'Type', 'Shown', 'Most', 'Least', 'Score', 'Self', 'Self minus others'
  ]]);
  sh.getRange(first, 1, n, 8).setValues(TRAITS.map(function (t, i) {
    var r = first + i;
    return [
      t,
      NEGATIVE.indexOf(t) >= 0 ? 'Negative' : 'Positive',
      '=COUNTIF(Responses!$A$2:$D, A' + r + ')',
      '=COUNTIF(Responses!$E$2:$E, A' + r + ')',
      '=COUNTIF(Responses!$F$2:$F, A' + r + ')',
      '=IF(OR(' + gate + ', C' + r + '=0), "", (D' + r + '-E' + r + ')/C' + r + ')',
      '=IFERROR((COUNTIF(Self!$E$2:$E, A' + r + ')-COUNTIF(Self!$F$2:$F, A' + r + '))' +
        '/COUNTIF(Self!$A$2:$D, A' + r + '), "")',
      '=IF(OR(F' + r + '="", G' + r + '=""), "", G' + r + '-F' + r + ')'
    ];
  }));

  sh.getRange('J4:L4').setValues([['Weakest strengths', 'Score', 'Self']]);
  sh.getRange('J5').setFormula('=IF(' + gate + ', "", CHOOSECOLS(SORT(FILTER(' + table + ', ' +
    types + '="Positive"), 6, TRUE), 1, 6, 7))');
  sh.getRange('N4:P4').setValues([['Biggest flaws', 'Score', 'Self']]);
  sh.getRange('N5').setFormula('=IF(' + gate + ', "", CHOOSECOLS(SORT(FILTER(' + table + ', ' +
    types + '="Negative"), 6, FALSE), 1, 6, 7))');

  var mirrorTop = last + 3;
  sh.getRange(mirrorTop, 1, 1, 4).setValues([['Mirrors', 'Flaw score', 'Closest strength', 'Strength score']]);
  sh.getRange(mirrorTop + 1, 1, MIRRORS.length, 4).setValues(MIRRORS.map(function (m) {
    var lookup = function (cell) {
      return '=IFERROR(VLOOKUP(' + cell + ', $A$' + first + ':$F$' + last + ', 6, FALSE), "")';
    };
    var r = mirrorTop + 1 + MIRRORS.indexOf(m);
    return [m[0], lookup('A' + r), m[1] || '(none)', m[1] ? lookup('C' + r) : ''];
  }));
  sh.getRange(mirrorTop + 1, 2, MIRRORS.length, 1).setNumberFormat('0.00');
  sh.getRange(mirrorTop + 1, 4, MIRRORS.length, 1).setNumberFormat('0.00');
  sh.getRange(mirrorTop, 1, 1, 4).setFontWeight('bold');

  sh.getRange(first, 6, n, 3).setNumberFormat('0.00');
  sh.getRange('K5:L' + last).setNumberFormat('0.00');
  sh.getRange('O5:P' + last).setNumberFormat('0.00');
  sh.getRange('A1').setFontWeight('bold');
  sh.getRange(4, 1, 1, 16).setFontWeight('bold');
  sh.setFrozenRows(4);
  [[1, 130], [2, 80], [3, 60], [4, 60], [5, 60], [6, 70], [7, 70], [8, 130], [9, 24],
   [10, 140], [11, 60], [12, 60], [13, 24], [14, 120], [15, 60], [16, 60]
  ].forEach(function (w) { sh.setColumnWidth(w[0], w[1]); });
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readCounts_() {
  var saved = {};
  try {
    saved = JSON.parse(PropertiesService.getScriptProperties().getProperty('COUNTS') || '{}') || {};
  } catch (e) {
    saved = {};
  }
  var counts = {};
  TRAITS.forEach(function (t) { counts[t] = Number(saved[t]) || 0; });
  return counts;
}

function pendingKeys_(props) {
  return props.getKeys().filter(function (k) { return k.indexOf(PENDING_PREFIX) === 0; });
}

function spreadsheet_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
}

function appendRows_(sheet, rows) {
  if (!rows.length) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

// A leading apostrophe makes Sheets store the text as typed, never as a formula.
function asText_(s) {
  return "'" + s;
}

function shuffle_(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
