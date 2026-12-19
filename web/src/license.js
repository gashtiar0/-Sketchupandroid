// Pro licence: single-use activation codes from the owner's Telegram bot, verified with an RSA signature.
const PUB = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA9nNj5XuELyHFMiuzHXBamNlulyImc8EMZgVBgsgv7NdAJ+Dd0kk/0sPYw3W22zf9AGzrboK3KIzRba8+VwzCldfpWWokWXccAaLzl+hvgsri4O9F2TkNtmD5+ZpBvviuUb3cJ2JWOLUZl2XkZUwn8noaRMQmt8JpQZv9bxQEC0N+KjS7E+1SshSxH1riQ2fAef+ci+WdfgCfhtslVEiJo94gqHPuHB7iA6AOGe8nynaBL7ANFh1n8p6740o293Gts7Dp2QiE31x2FYtCsk+fDz6YUaF8xae/baG/2w16ItqZECUSQSKV51SeoXcJ6DGTxTjR7mmvKTUXnFgi39oeWwIDAQAB';
const CONFIG_URL = 'https://raw.githubusercontent.com/gashtiar0/-Sketchupandroid/main/license.json';
const BUILT_IN = { server: 'https://script.google.com/macros/s/AKfycbzC4zDXHG-Uv1f4kZrw6yRpby0no3aaoVNqERHHiFLJ0huMi3FoZhhdXCVZovQ0sbqD/exec', bot: '' };
export const PLAN_NAMES = { test: 'تیست', week: 'هەفتانە', month: 'مانگانە', year: 'ساڵانە', life: 'Unlimited' };
export const PLAN_ICONS = { test: '🧪', week: '📅', month: '🗓', year: '📆', life: '♾' };
export const LIC = { state: 'off', data: null, cfg: { ...BUILT_IN } };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } } };

export function deviceId() {
  try { if (window.Android?.deviceId) { const d = window.Android.deviceId(); if (d) return d; } } catch (e) { }
  let d = ls.get('sk_dev');
  if (!d) { const a = new Uint8Array(6); crypto.getRandomValues(a); d = [...a].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().replace(/(.{4})(?=.)/g, '$1-'); ls.set('sk_dev', d); }
  return d;
}
function b64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
let keyP = null;
async function verifySig(lic, sig) {
  try {
    keyP ||= crypto.subtle.importKey('spki', b64(PUB), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await keyP, b64(sig), new TextEncoder().encode(lic));
  } catch (e) { console.warn(e); return false; }
}
const pend = {}; let seq = 0;
window.__skHttp = (id, code, body) => { const p = pend[id]; if (!p) return; delete pend[id]; p(code, body); };
function parse(body) {
  try { return JSON.parse(body); } catch (e) { throw new Error('سێرڤەر وەڵامی هەڵەی دایەوە — لە Deploy دڵنیابە Who has access = Anyone بێت'); }
}
async function fetchJSON(url, ms = 9000) {
  if (window.Android?.httpGet) {
    return new Promise((res, rej) => {
      const id = 'h' + (++seq); const t = setTimeout(() => { delete pend[id]; rej(new Error('timeout')); }, ms + 15000);
      pend[id] = (code, body) => { clearTimeout(t); if (code < 0) return rej(new Error('net: ' + body)); try { res(parse(body)); } catch (e) { rej(e); } };
      window.Android.httpGet(id, url);
    });
  }
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, cache: 'no-store' }); return parse(await r.text()); } finally { clearTimeout(t); }
}
export async function loadConfig() {
  const cached = ls.get('sk_lcfg'); if (cached) { try { const j = JSON.parse(cached); if (j.server) LIC.cfg.server = j.server; if (j.bot) LIC.cfg.bot = j.bot; } catch (e) { } }
  try {
    const j = await fetchJSON(CONFIG_URL + '?t=' + Date.now(), 7000);
    if (j && typeof j.server === 'string') { LIC.cfg.server = j.server || BUILT_IN.server; LIC.cfg.bot = j.bot || LIC.cfg.bot || ''; }
  } catch (e) { }
  if (LIC.cfg.server && !LIC.cfg.bot) { try { const i = await fetchJSON(LIC.cfg.server + '?a=info'); if (i.bot) LIC.cfg.bot = i.bot; if (i.time) seen(i.time); } catch (e) { } }
  ls.set('sk_lcfg', JSON.stringify(LIC.cfg));
  return LIC.cfg;
}
// trusted "now": never earlier than the latest time we have seen (stops turning the clock back)
function seen(t) { const s = +ls.get('sk_seen') || 0; if (t > s) ls.set('sk_seen', String(t)); }
export function now() { const s = +ls.get('sk_seen') || 0; const n = Date.now(); if (n > s) { seen(n); return n; } return s; }

export async function readLicence() {
  const raw = ls.get('sk_lic'); if (!raw) return null;
  try {
    const { lic, sig } = JSON.parse(raw); if (!(await verifySig(lic, sig))) return null;
    const d = JSON.parse(lic); if (d.dev !== deviceId()) return null;
    return d;
  } catch (e) { return null; }
}
export function status(d) {
  if (!d) return 'none';
  if (d.revoked) return 'revoked';
  if (d.exp && now() > d.exp) return 'expired';
  return 'active';
}
export const daysLeft = d => (d?.exp ? Math.max(0, Math.ceil((d.exp - now()) / 86400000)) : Infinity);
export async function activate(code) {
  if (!LIC.cfg.server) throw new Error('سێرڤەری چالاککردن ئامادە نییە');
  code = code.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^SK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw new Error('شێوەی کۆدەکە هەڵەیە (SK-XXXX-XXXX-XXXX)');
  let j; try { j = await fetchJSON(`${LIC.cfg.server}?a=activate&code=${encodeURIComponent(code)}&dev=${encodeURIComponent(deviceId())}`, 25000); }
  catch (e) { throw new Error(/^net|timeout|Failed|abort/i.test(e.message) ? 'پەیوەندی بە سێرڤەرەوە نەکرا — دووبارە هەوڵ بدەرەوە (' + e.message.slice(0, 60) + ')' : e.message); }
  if (!j.ok) throw new Error(j.err || 'چالاککردن سەرکەوتوو نەبوو');
  if (!(await verifySig(j.signed.lic, j.signed.sig))) throw new Error('وەڵامی سێرڤەر دروست نییە');
  if (j.time) seen(j.time);
  ls.set('sk_lic', JSON.stringify(j.signed));
  LIC.data = JSON.parse(j.signed.lic); LIC.state = status(LIC.data);
  return LIC.data;
}
// after an update/reinstall the server gives back this device's plan, so no code has to be typed again
export async function restore() {
  if (!LIC.cfg.server) return null;
  try {
    const j = await fetchJSON(`${LIC.cfg.server}?a=restore&dev=${encodeURIComponent(deviceId())}`, 20000);
    if (j.time) seen(j.time);
    if (!j.ok || !(await verifySig(j.signed.lic, j.signed.sig))) return null;
    const d = JSON.parse(j.signed.lic); if (d.dev !== deviceId()) return null;
    ls.set('sk_lic', JSON.stringify(j.signed)); LIC.data = d; LIC.state = status(d);
    return d;
  } catch (e) { return null; }
}
// online re-check: revocation + server time
export async function recheck() {
  if (!LIC.cfg.server || !LIC.data) return;
  try {
    const j = await fetchJSON(`${LIC.cfg.server}?a=check&code=${encodeURIComponent(LIC.data.code)}&dev=${encodeURIComponent(deviceId())}`);
    if (j.time) seen(j.time);
    if (!j.ok && (j.err === 'revoked' || j.err === 'device' || j.err === 'not_found')) { ls.del('sk_lic'); LIC.data = { ...LIC.data, revoked: true }; }
  } catch (e) { }
  LIC.state = status(LIC.data);
}
export function signOut() { ls.del('sk_lic'); LIC.data = null; LIC.state = 'none'; }
