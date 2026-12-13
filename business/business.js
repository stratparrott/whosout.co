/* whosout.co/business: the sales page. Draws the example Ping cards and runs the
   signup form (convex/partnerPortal.ts signUp + signIn). After the emailed code,
   the sign-in token is saved where the portal (/business/portal/) looks for it. */
(() => {
'use strict';
const CONVEX = window.WHOSOUT_CONVEX_URL || 'https://expert-donkey-696.convex.cloud';
const KEY = 'whosout-partner-token';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Old links: invites and #claim went to /business/ before the portal moved.
const params = new URLSearchParams(location.search);
if (params.get('invite') || params.get('billing')) { location.replace(`portal/${location.search}`); return; }
if (location.hash === '#claim') history.replaceState(null, '', '#signup');
if (localStorage.getItem(KEY)) { const a = $('signinLink'); a.textContent = 'Your dashboard'; }

// ---------- Example cards (drawn like the app's Ping card) ----------
const pad = (n) => String(n).padStart(2, '0');
const t12 = (d) => `${d.getHours() % 12 || 12}${d.getMinutes() ? ':' + pad(d.getMinutes()) : ''} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
const until = t12(new Date(Math.ceil((Date.now() + 90 * 60000) / 900000) * 900000));
const HILLS = `<svg viewBox="0 0 300 78" preserveAspectRatio="none"><rect width="300" height="78" fill="#FFE7A8"/><circle cx="250" cy="10" r="30" fill="#FFC640" stroke="#C7D3C2" stroke-width="2"/><path d="M0 60 Q60 34 130 56 T300 50 V78 H0Z" fill="#9CC9A0"/><path d="M0 70 Q90 52 180 68 T300 64 V78 H0Z" fill="#6FAE84"/></svg>`;
const BRAND = `<svg viewBox="0 0 300 78" preserveAspectRatio="none"><rect width="300" height="78" fill="#F6C9B8"/><circle cx="246" cy="6" r="34" fill="#FFD66B" stroke="#C7D3C2" stroke-width="2"/><rect y="60" width="300" height="18" fill="#5B8C6E"/></svg>`;
const STD_BADGE = `<svg class="badge" viewBox="0 0 66 66" aria-hidden="true"><circle cx="33" cy="33" r="30" fill="#CFE3D8" stroke="#1F2A24" stroke-width="2.4"/><path d="M18 46h30M22 46V28l11-8 11 8v18" fill="#fff" stroke="#1F2A24" stroke-width="2.4" stroke-linejoin="round"/><rect x="29" y="35" width="8" height="11" fill="#FFC640" stroke="#1F2A24" stroke-width="2"/></svg>`;
const LOGO = `<svg class="badge" viewBox="0 0 66 66" role="img" aria-label="Maple &amp; Moss logo"><circle cx="33" cy="33" r="30" fill="#FFFDF7" stroke="#5B8C6E" stroke-width="4"/><path d="M33 15c6 7 12 11 12 19a12 12 0 0 1-24 0c0-8 6-12 12-19Z" fill="#5B8C6E"/><path d="M33 26v24" stroke="#FFFDF7" stroke-width="2.4" stroke-linecap="round"/><text x="33" y="58" text-anchor="middle" font-family="Outfit,sans-serif" font-weight="800" font-size="7" fill="#3A2E28">MAPLE&amp;MOSS</text></svg>`;
const fam = `<div class="fam"><i aria-hidden="true">R</i><span>The Riveras<small>with Ava &amp; Theo</small></span></div>`;
const close = new Date(); close.setHours(18, 0, 0, 0);
const hoursPill = Date.now() < close.getTime() && new Date().getHours() >= 8 ? 'Open till 6 PM' : new Date().getHours() < 8 ? 'Opens 8 AM' : 'Closed now';
const tom = new Date(Date.now() + 86400000);
const day = tom.toLocaleDateString('en-US', { weekday: 'short' });

const CARDS = {
  standard: `<div class="scene">${HILLS}<span class="rib">HERE NOW</span></div><div class="pb"><div class="tr">${STD_BADGE}<div><strong>Maple &amp; Moss Play Café</strong><small>Here now · until ${until}</small></div></div>${fam}</div>`,
  claimed: `<div class="scene">${BRAND}<span class="rib">HERE NOW</span></div><div class="pb"><div class="tr">${LOGO}<div><span class="cl">✓ CLAIMED PLACE</span><strong>Maple &amp; Moss Play Café</strong><small>Here now · until ${until}</small></div></div>
    <div class="pills"><span style="background:#FFF1C9">${hoursPill}</span><span style="background:#F1DFCC">Coffee bar</span><span style="background:#CFE3D8">Under-5s area</span></div>
    <span class="cnt">📅 2 upcoming events</span>${fam}
    <div class="ev"><b>Toddler story time <span aria-hidden="true">↗</span></b><small>${day} · 10 AM to 11 AM</small></div></div>`,
};
CARDS['claimed-hero'] = CARDS.claimed;
document.querySelectorAll('[data-card]').forEach((el) => { el.innerHTML = CARDS[el.dataset.card]; });

// The plan buttons remember the choice for the portal's Billing tab.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-plan]');
  if (a) sessionStorage.setItem('whosout-plan', a.dataset.plan);
});

// ---------- Signup ----------
async function call(kind, path, args) {
  const res = await fetch(`${CONVEX}/api/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: `partnerPortal:${path}`, args, format: 'json' }),
  });
  const body = await res.json().catch(() => ({ status: 'error' }));
  if (body.status === 'success') return body.value;
  throw new Error(typeof body.errorData === 'string' ? body.errorData : 'Something went wrong. Please try again.');
}
const say = (text, ok) => { $('smsg').innerHTML = text ? `<div class="msg ${ok ? 'ok' : 'err'}" role="status">${esc(text)}</div>` : ''; };
let email = '';

$('fs').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button');
  const v = (id) => $(id).value.trim();
  const missing = ['sb', 'sa', ...($('snp').checked ? [] : ['sw']), 'sn', 'sr', 'se'].find((id) => !v(id));
  if (missing) { say('Please fill in every field marked *.'); $(missing).focus(); return; }
  if (!$('se').checkValidity()) { say('That email doesn’t look right.'); $('se').focus(); return; }
  btn.disabled = true;
  try {
    email = v('se');
    await call('mutation', 'signUp', { business: v('sb'), address: v('sa'), website: v('sw'), name: v('sn'), role: v('sr'), email, phone: v('sp'), nonprofit: $('snp').checked, company: $('sco').value });
    f.classList.add('hide'); $('fv').classList.remove('hide');
    $('sentTo').textContent = `We sent it to ${email}. It works for 15 minutes. Can’t find it? Check spam.`;
    say(''); $('sv').focus();
  } catch (x) { say(x.message); } finally { btn.disabled = false; }
});

$('fv').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  try {
    const r = await call('mutation', 'signIn', { email, code: $('sv').value });
    if (!r.ok) { say(r.error); return; }
    localStorage.setItem(KEY, r.token);
    say('You’re in! Taking you to set up your listing…', true);
    location.href = 'portal/';
  } catch (x) { say(x.message); } finally { btn.disabled = false; }
});
$('snp').addEventListener('change', () => { const np = $('snp').checked; $('swreq').textContent = np ? '(optional)' : '*'; $('domhint').classList.toggle('hide', np); });
$('sback').addEventListener('click', () => { $('fv').classList.add('hide'); $('fs').classList.remove('hide'); say(''); });
})();
