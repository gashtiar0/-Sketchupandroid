/**
 * Skechup — licence server + Telegram bot (Google Apps Script)
 * گەشتیار یوسف و تیمی پرۆفیسۆر
 *
 * Setup (once):
 *  1. script.google.com → New project → paste this whole file.
 *  2. Fill CONFIG below (token, owner chat id, private key).
 *  3. Run the function `setup` (▶ Run) and allow the permissions.
 *  4. Deploy → New deployment → type "Web app" → Execute as: Me, Who has access: Anyone → Deploy.
 *  5. Open the web-app URL once with  ?a=webhook  at the end  (it connects the bot).
 */
var CONFIG = {
  TOKEN: 'PUT_BOT_TOKEN_HERE',
  OWNER: 'PUT_OWNER_CHAT_ID_HERE',
  PRIVATE_KEY: 'PUT_PRIVATE_KEY_PEM_HERE',
  APP: 'Skechup',
  // the Web app link (ends with /exec) — the bot always uses this one
  URL: 'PUT_WEB_APP_URL_HERE',
  TEST_DAYS: 3,
};
var PLANS = {
  test: { name: 'تیست', days: CONFIG.TEST_DAYS, icon: '🧪' },
  week: { name: 'هەفتانە', days: 7, icon: '📅' },
  month: { name: 'مانگانە', days: 30, icon: '🗓' },
  year: { name: 'ساڵانە', days: 365, icon: '📆' },
  life: { name: 'Unlimited', days: 0, icon: '♾' },
};
var BTN = {
  test: '🧪 کۆدی تیست', week: '📅 کۆدی هەفتانە', month: '🗓 کۆدی مانگانە', year: '📆 کۆدی ساڵانە', life: '♾ کۆدی Unlimited',
  list: '📋 کۆدەکان', stats: '📊 ئامار', revoke: '❌ هەڵوەشاندنەوەی کۆد', help: 'ℹ️ یارمەتی', active: '👥 بەکارهێنەرە چالاکەکان',
};
var HEAD = ['code', 'plan', 'created', 'status', 'device', 'activated', 'expires', 'note'];

// ---------------- storage (Google Sheet) ----------------
function sheet_() {
  var p = PropertiesService.getScriptProperties(); var id = p.getProperty('SHEET');
  var ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('Skechup Licences'); p.setProperty('SHEET', ss.getId()); var sh0 = ss.getSheets()[0]; sh0.setName('codes'); sh0.appendRow(HEAD); }
  return ss.getSheetByName('codes');
}
function rows_() { var sh = sheet_(); var v = sh.getDataRange().getValues(); return { sh: sh, v: v }; }
function findCode_(code) { var r = rows_(); for (var i = 1; i < r.v.length; i++) if (String(r.v[i][0]).toUpperCase() === code) return { sh: r.sh, row: i + 1, rec: r.v[i] }; return null; }
function newCode_() {
  var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; var s = '';
  for (var i = 0; i < 12; i++) s += A.charAt(Math.floor(Math.random() * A.length));
  return 'SK-' + s.substr(0, 4) + '-' + s.substr(4, 4) + '-' + s.substr(8, 4);
}
function createCode_(plan, note) {
  var code = newCode_(); while (findCode_(code)) code = newCode_();
  sheet_().appendRow([code, plan, new Date(), 'unused', '', '', '', note || '']);
  return code;
}

// ---------------- signing ----------------
function sign_(obj) {
  var lic = JSON.stringify(obj);
  var sig = Utilities.base64Encode(Utilities.computeRsaSha256Signature(lic, CONFIG.PRIVATE_KEY));
  return { lic: lic, sig: sig };
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------------- app API (GET) ----------------
function doGet(e) {
  var a = (e.parameter.a || '').toLowerCase();
  if (a === 'webhook') return json_(setWebhook_());
  if (a === 'info') return json_({ ok: true, bot: botName_(), time: Date.now() });
  if (a === 'activate') return json_(activate_(String(e.parameter.code || '').trim().toUpperCase(), String(e.parameter.dev || '')));
  if (a === 'restore') return json_(restore_(String(e.parameter.dev || '')));
  if (a === 'check') return json_(check_(String(e.parameter.code || '').trim().toUpperCase(), String(e.parameter.dev || '')));
  return json_({ ok: true, app: CONFIG.APP, time: Date.now() });
}
function activate_(code, dev) {
  if (!code || !dev) return { ok: false, err: 'کۆد یان ناسنامەی ئامێر نییە' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var f = findCode_(code); if (!f) return { ok: false, err: 'ئەم کۆدە دروست نییە' };
    var r = f.rec; var status = r[3];
    if (status === 'revoked') return { ok: false, err: 'ئەم کۆدە هەڵوەشێنراوەتەوە' };
    if (status === 'used') {
      if (String(r[4]) !== dev) return { ok: false, err: 'ئەم کۆدە پێشتر بەکارهاتووە' };
      // same device re-activating (e.g. after reinstall)
      var lic0 = { code: code, plan: r[1], dev: dev, start: new Date(r[5]).getTime(), exp: r[6] ? new Date(r[6]).getTime() : 0, t: Date.now() };
      return { ok: true, plan: r[1], signed: sign_(lic0), time: Date.now() };
    }
    var p = PLANS[r[1]]; var now = new Date(); var exp = p.days ? new Date(now.getTime() + p.days * 86400000) : '';
    f.sh.getRange(f.row, 4, 1, 4).setValues([['used', dev, now, exp]]);
    var lic = { code: code, plan: r[1], dev: dev, start: now.getTime(), exp: exp ? exp.getTime() : 0, t: Date.now() };
    try { send_(CONFIG.OWNER, '✅ کۆدێک چالاک کرا\n' + p.icon + ' پلان: ' + p.name + '\nکۆد: <code>' + code + '</code>\nئامێر: <code>' + dev + '</code>\nبەسەرچوون: ' + (exp ? fmtDate_(exp) : 'هەمیشەیی')); } catch (e) { }
    return { ok: true, plan: r[1], signed: sign_(lic), time: Date.now() };
  } finally { lock.releaseLock(); }
}
// after an update or reinstall: give back the newest plan this device already activated, no code needed
function restore_(dev) {
  if (!dev) return { ok: false, err: 'none', time: Date.now() };
  var r = rows_(); var best = null;
  for (var i = 1; i < r.v.length; i++) {
    var x = r.v[i]; if (x[3] !== 'used' || String(x[4]) !== dev) continue;
    var exp = x[6] ? new Date(x[6]).getTime() : 0;
    var score = exp === 0 ? Infinity : exp;
    if (!best || score > best.score) best = { x: x, exp: exp, score: score };
  }
  if (!best) return { ok: false, err: 'none', time: Date.now() };
  var x = best.x;
  var lic = { code: String(x[0]).toUpperCase(), plan: x[1], dev: dev, start: new Date(x[5]).getTime(), exp: best.exp, t: Date.now() };
  return { ok: true, plan: x[1], signed: sign_(lic), time: Date.now() };
}
function check_(code, dev) {
  var f = findCode_(code); if (!f) return { ok: false, err: 'not_found', time: Date.now() };
  var r = f.rec;
  if (r[3] === 'revoked') return { ok: false, err: 'revoked', time: Date.now() };
  if (String(r[4]) !== dev) return { ok: false, err: 'device', time: Date.now() };
  return { ok: true, plan: r[1], exp: r[6] ? new Date(r[6]).getTime() : 0, time: Date.now() };
}

// ---------------- Telegram bot (webhook) ----------------
function tg_(method, payload) {
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + CONFIG.TOKEN + '/' + method, { method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true });
  return JSON.parse(res.getContentText());
}
function send_(chat, text, extra) { var p = { chat_id: chat, text: text, parse_mode: 'HTML', disable_web_page_preview: true }; for (var k in (extra || {})) p[k] = extra[k]; return tg_('sendMessage', p); }
function keyboard_() {
  return { keyboard: [[BTN.test, BTN.week], [BTN.month, BTN.year], [BTN.life], [BTN.list, BTN.stats], [BTN.active, BTN.revoke], [BTN.help]], resize_keyboard: true, is_persistent: true };
}
function botName_() {
  var c = CacheService.getScriptCache(); var n = c.get('botname'); if (n) return n;
  try { var me = tg_('getMe', {}); n = me.result.username; c.put('botname', n, 21600); return n; } catch (e) { return ''; }
}
function hookUrl_() { return (CONFIG.URL && CONFIG.URL.indexOf('/exec') > 0) ? CONFIG.URL : ScriptApp.getService().getUrl(); }
function setWebhook_() {
  var url = hookUrl_();
  var r = tg_('setWebhook', { url: url, drop_pending_updates: true, allowed_updates: ['message', 'callback_query'] });
  return { ok: r.ok, url: url, bot: botName_(), telegram: r.description };
}
function fmtDate_(d) { return Utilities.formatDate(new Date(d), 'Asia/Baghdad', 'yyyy-MM-dd HH:mm'); }
function isOwner_(id) { return String(id) === String(CONFIG.OWNER); }

function processUpdate_(up) {
  // Apps Script answers with a redirect, so Telegram may resend an update: ignore repeats
  var cache = CacheService.getScriptCache();
  if (cache.get('u' + up.update_id)) return;
  cache.put('u' + up.update_id, '1', 21600);
  try {
    if (up.message) handleMessage_(up.message);
    if (up.callback_query) handleCallback_(up.callback_query);
  } catch (err) { try { send_(CONFIG.OWNER, '⚠️ هەڵە: ' + err); } catch (e2) { } }
}
function doPost(e) {
  try { processUpdate_(JSON.parse(e.postData.contents)); } catch (err) { }
  return HtmlService.createHtmlOutput('ok');
}
// Runs every minute: if Telegram got stuck on the webhook, pull the waiting messages, answer them, and re-attach the webhook
function watchdog() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try {
    var url = hookUrl_();
    var info = tg_('getWebhookInfo', {}).result || {};
    if (info.url === url && !info.pending_update_count) return;
    tg_('deleteWebhook', { drop_pending_updates: false });
    var ups = (tg_('getUpdates', { timeout: 0, limit: 100, allowed_updates: ['message', 'callback_query'] }).result) || [];
    var last = 0;
    for (var i = 0; i < ups.length; i++) { processUpdate_(ups[i]); last = ups[i].update_id; }
    if (last) tg_('getUpdates', { offset: last + 1, timeout: 0, limit: 1 });
    tg_('setWebhook', { url: url, max_connections: 1, allowed_updates: ['message', 'callback_query'] });
  } finally { lock.releaseLock(); }
}
function installWatchdog_() {
  var t = ScriptApp.getProjectTriggers();
  for (var i = 0; i < t.length; i++) if (t[i].getHandlerFunction() === 'watchdog') ScriptApp.deleteTrigger(t[i]);
  ScriptApp.newTrigger('watchdog').timeBased().everyMinutes(1).create();
}
// Run this from the editor if the bot stops answering: clears stuck updates and re-registers the webhook
function fixBot() {
  var url = hookUrl_();
  installWatchdog_();
  Logger.log('Watchdog installed (every minute)');
  Logger.log('Web app URL: ' + url);
  Logger.log('before: ' + JSON.stringify(tg_('getWebhookInfo', {}).result));
  tg_('deleteWebhook', { drop_pending_updates: true });
  var r = tg_('setWebhook', { url: url, drop_pending_updates: true, max_connections: 1, allowed_updates: ['message', 'callback_query'] });
  Logger.log('setWebhook: ' + JSON.stringify(r));
  Utilities.sleep(1500);
  Logger.log('after: ' + JSON.stringify(tg_('getWebhookInfo', {}).result));
  send_(CONFIG.OWNER, '✅ بۆتەکە دووبارە ڕێکخرایەوە', { reply_markup: keyboard_() });
}
function planMsg_(plan, code) {
  var p = PLANS[plan];
  return p.icon + ' <b>کۆدی ' + p.name + '</b>\n\n<code>' + code + '</code>\n\n⏳ ماوە: ' + (p.days ? p.days + ' ڕۆژ (لە کاتی چالاککردنەوە)' : 'هەمیشەیی') + '\n🔒 تەنها یەکجار و لەسەر یەک مۆبایل بەکاردێت\n\n<i>کلیک لە کۆدەکە بکە بۆ کۆپیکردن</i>';
}
function handleMessage_(m) {
  var chat = m.chat.id; var text = (m.text || '').trim(); var from = m.from || {};
  if (!isOwner_(chat)) {
    var dev = '';
    var mm = text.match(/^\/start\s+dev_([A-Za-z0-9-]+)/); if (mm) dev = mm[1];
    send_(chat, 'سڵاو ' + (from.first_name || '') + ' 👋\nبەخێربێیت بۆ بۆتی <b>' + CONFIG.APP + '</b>.\n\nداواکارییەکەت گەیشت بە خاوەنی بەرنامەکە. بەم زووانە کۆدی چالاککردنت بۆ دەنێرێت.\n\nپلانەکان: تیست، هەفتانە، مانگانە، ساڵانە، Unlimited');
    var kb = { inline_keyboard: [[{ text: '🧪 تیست', callback_data: 'give:test:' + chat }, { text: '📅 هەفتە', callback_data: 'give:week:' + chat }, { text: '🗓 مانگ', callback_data: 'give:month:' + chat }], [{ text: '📆 ساڵ', callback_data: 'give:year:' + chat }, { text: '♾ Unlimited', callback_data: 'give:life:' + chat }]] };
    send_(CONFIG.OWNER, '🔔 داواکاری نوێ\n👤 ' + (from.first_name || '') + ' ' + (from.last_name || '') + (from.username ? ' (@' + from.username + ')' : '') + '\n🆔 ' + chat + (dev ? '\n📱 ئامێر: <code>' + dev + '</code>' : '') + (text && !mm ? '\n💬 ' + text : '') + '\n\nکۆدێک بنێرە بۆی:', { reply_markup: kb });
    return;
  }
  var cache = CacheService.getScriptCache();
  var waiting = cache.get('wait' + chat);
  if (waiting === 'revoke' && /^SK-/i.test(text)) {
    cache.remove('wait' + chat); var f = findCode_(text.toUpperCase());
    if (!f) { send_(chat, '❗ ئەم کۆدە نەدۆزرایەوە', { reply_markup: keyboard_() }); return; }
    f.sh.getRange(f.row, 4).setValue('revoked'); send_(chat, '❌ کۆدەکە هەڵوەشێنرایەوە: <code>' + f.rec[0] + '</code>\nبەرنامەکە لە مۆبایلەکەیدا دادەخرێت کاتێک ئینتەرنێتی هەبێت.', { reply_markup: keyboard_() }); return;
  }
  var plan = null; for (var k in PLANS) if (text === BTN[k] || text === '/' + k) plan = k;
  if (plan) { var code = createCode_(plan, 'bot'); send_(chat, planMsg_(plan, code), { reply_markup: keyboard_() }); return; }
  if (text === BTN.list || text === '/list') {
    var r = rows_(); var out = []; for (var i = r.v.length - 1; i >= 1 && out.length < 25; i--) { var x = r.v[i]; var st = x[3] === 'unused' ? '⚪️ بەکارنەهاتوو' : x[3] === 'used' ? '🟢 چالاک' : '🔴 هەڵوەشاوە'; out.push(PLANS[x[1]].icon + ' <code>' + x[0] + '</code> — ' + st + (x[6] ? ' — تا ' + fmtDate_(x[6]) : (x[3] === 'used' ? ' — هەمیشەیی' : ''))); }
    send_(chat, out.length ? '📋 <b>دوایین کۆدەکان</b>\n\n' + out.join('\n') : 'هێشتا هیچ کۆدێک دروست نەکراوە', { reply_markup: keyboard_() }); return;
  }
  if (text === BTN.stats || text === '/stats') {
    var r2 = rows_(); var s = { total: 0, unused: 0, used: 0, revoked: 0, active: 0 }; var byPlan = {}; var now = Date.now();
    for (var j = 1; j < r2.v.length; j++) { var y = r2.v[j]; s.total++; s[y[3]]++; if (y[3] === 'used' && (!y[6] || new Date(y[6]).getTime() > now)) { s.active++; byPlan[y[1]] = (byPlan[y[1]] || 0) + 1; } }
    var lines = []; for (var pk in PLANS) lines.push(PLANS[pk].icon + ' ' + PLANS[pk].name + ': ' + (byPlan[pk] || 0));
    send_(chat, '📊 <b>ئامار</b>\n\nکۆی کۆدەکان: ' + s.total + '\n⚪️ بەکارنەهاتوو: ' + s.unused + '\n🟢 بەکارهاتوو: ' + s.used + '\n🔴 هەڵوەشاوە: ' + s.revoked + '\n\n👥 بەکارهێنەری چالاکی ئێستا: ' + s.active + '\n' + lines.join('\n'), { reply_markup: keyboard_() }); return;
  }
  if (text === BTN.active) {
    var r3 = rows_(); var now2 = Date.now(); var out2 = [];
    for (var q = r3.v.length - 1; q >= 1 && out2.length < 30; q--) { var z = r3.v[q]; if (z[3] === 'used' && (!z[6] || new Date(z[6]).getTime() > now2)) { var left = z[6] ? Math.ceil((new Date(z[6]).getTime() - now2) / 86400000) + ' ڕۆژ ماوە' : 'هەمیشەیی'; out2.push(PLANS[z[1]].icon + ' <code>' + z[0] + '</code> — ' + left); } }
    send_(chat, out2.length ? '👥 <b>بەکارهێنەرە چالاکەکان</b>\n\n' + out2.join('\n') : 'هیچ بەکارهێنەرێکی چالاک نییە', { reply_markup: keyboard_() }); return;
  }
  if (text === BTN.revoke) { cache.put('wait' + chat, 'revoke', 600); send_(chat, 'کۆدەکە بنێرە کە دەتەوێت هەڵیبوەشێنیتەوە (SK-....)'); return; }
  send_(chat, '👋 <b>بەخێربێیت، خاوەنی ' + CONFIG.APP + '</b>\n\nدوگمەکانی خوارەوە بەکاربهێنە:\n' + BTN.test + ' — ' + CONFIG.TEST_DAYS + ' ڕۆژ\n' + BTN.week + ' — 7 ڕۆژ\n' + BTN.month + ' — 30 ڕۆژ\n' + BTN.year + ' — 365 ڕۆژ\n' + BTN.life + ' — هەمیشەیی\n\nهەر کۆدێک تەنها یەکجار و لەسەر یەک مۆبایل کار دەکات. کاتەکە لە ساتی چالاککردنەوە دەست پێدەکات.\n\nکە کەسێک لە بەرنامەکەوە داوای کۆد بکات، ئاگادارت دەکەمەوە و بە یەک کلیک کۆدی بۆ دەنێریت.', { reply_markup: keyboard_() });
}
function handleCallback_(cq) {
  var chat = cq.message.chat.id; var d = cq.data || '';
  tg_('answerCallbackQuery', { callback_query_id: cq.id });
  if (!isOwner_(chat)) return;
  var m = d.match(/^give:(\w+):(-?\d+)$/); if (!m || !PLANS[m[1]]) return;
  var code = createCode_(m[1], 'user ' + m[2]);
  send_(m[2], '🎉 کۆدی چالاککردنی بەرنامەکەت:\n\n' + planMsg_(m[1], code) + '\n\nلەناو بەرنامەکە لە شاشەی چالاککردن بینووسە.');
  send_(chat, '✅ نێردرا بۆ ' + m[2] + '\n' + planMsg_(m[1], code), { reply_markup: keyboard_() });
}

// run once from the editor
function setup() {
  sheet_();
  Logger.log('Sheet ready. Bot: @' + botName_());
  if (CONFIG.URL.indexOf('/exec') > 0) { installWatchdog_(); Logger.log('Watchdog installed'); }
  Logger.log('Now: Deploy → New deployment → Web app (Execute as: Me, Access: Anyone), then open the URL with ?a=webhook');
}
