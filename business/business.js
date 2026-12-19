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
if (params.get('invite') || params.get('billing')) { location.replace(`/business/portal/${location.search}`); return; }
if (location.hash === '#claim') history.replaceState(null, '', '#signup');
if (localStorage.getItem(KEY) && $('signinLink')) $('signinLink').textContent = 'Your dashboard';

// ---------- Example cards (drawn like the app) ----------
// Feed card: mobile/src/components/ping-card.tsx. Place page: mobile/src/app/ping/[id].tsx.
// The standard card uses the app's own scenery and camp badge (mobile/src/brand/art.ts),
// copied as SVG. The example business, family and events are made up.
const pad = (n) => String(n).padStart(2, '0');
const t12 = (d) => `${d.getHours() % 12 || 12}${d.getMinutes() ? ':' + pad(d.getMinutes()) : ''} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
const until = t12(new Date(Math.ceil((Date.now() + 90 * 60000) / 900000) * 900000));
const SCENERY = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" preserveAspectRatio="xMidYMax slice"><circle cx="330" cy="32" r="15" fill="#FFC640" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M-10 100 L-10 62 L40 40 L80 58 L130 30 L180 60 L220 46 L260 64 L300 44 L350 62 L410 50 L410 100 Z" fill="#4C9179" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M117 38 L130 30 L143 38 L136 40 L130 36 L124 40 Z" fill="#FFFDF7" stroke="#3A2E28" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M-10 100 L-10 80 Q60 64 130 78 Q210 92 290 74 Q350 64 410 76 L410 100 Z" fill="#9DBF5A" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="34" y="91" width="4" height="6" fill="#AD7045" stroke="#3A2E28" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 58 L43.5888 77.72 L28.4112 77.72 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 68.2 L46.54 92 L25.46 92 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="54" y="91" width="4" height="6" fill="#AD7045" stroke="#3A2E28" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M56 64 L63.5888 80.24 L48.4112 80.24 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M56 72.4 L66.53999999999999 92 L45.46 92 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="370" y="91" width="4" height="6" fill="#AD7045" stroke="#3A2E28" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M372 58 L379.5888 77.72 L364.4112 77.72 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M372 68.2 L382.54 92 L361.46 92 Z" fill="#2F6E55" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CAMP_BADGE = `<svg aria-hidden="true" class="badge" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#FFC640" stroke="#3A2E28" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="50" cy="50" r="39" fill="#FFE9A8" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.799999999999997 72 A39 39 0 0 0 82.2 72 Z" fill="#9DBF5A" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 38 L46 28 L54 38 Z" fill="#EB684A" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="36" y="38" width="18" height="5" fill="#E9B770" stroke="#3A2E28" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M39 43 V72 M51 43 V72 M39 52 H51 M39 61 H51" fill="none" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M54 39 Q61 41 65 55 Q69 67 77 68 L77 73 Q66 73 61 59 Q57 46 54 45 Z" fill="#4C9179" stroke="#3A2E28" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// The example business's own header artwork: its play room, no text.
const HEADER = `<svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<rect width="400" height="100" fill="#F7DCC8"/><rect y="66" width="400" height="34" fill="#5B8C6E"/><rect y="86" width="400" height="14" fill="#C98F5E"/>
<path d="M0 86H400M60 86V100M150 86V100M240 86V100M330 86V100" stroke="#A9714A" stroke-width="1.5"/>
<g stroke="#3A2E28" stroke-width="2" stroke-linejoin="round"><path d="M22 66V34a22 22 0 0 1 44 0v32Z" fill="#CFE7F0"/><path d="M44 12V66M22 40H66" stroke="#FFFDF7" stroke-width="3"/><path d="M22 66V34a22 22 0 0 1 44 0v32Z" fill="none"/>
<path d="M318 66V34a22 22 0 0 1 44 0v32Z" fill="#CFE7F0"/><path d="M340 12V66M318 40H362" stroke="#FFFDF7" stroke-width="3"/><path d="M318 66V34a22 22 0 0 1 44 0v32Z" fill="none"/></g>
<path d="M0 6Q100 26 200 8T400 10" fill="none" stroke="#3A2E28" stroke-width="1.5"/>
<g stroke="#3A2E28" stroke-width="1.5" stroke-linejoin="round"><path d="M30 11l8 14 8-12Z" fill="#FFC640"/><path d="M80 18l7 13 9-12Z" fill="#EB684A"/><path d="M130 20l8 13 8-13Z" fill="#9DBF5A"/><path d="M180 12l8 13 8-13Z" fill="#FFC640"/><path d="M232 10l8 13 8-12Z" fill="#EB684A"/><path d="M284 13l8 13 8-12Z" fill="#9DBF5A"/><path d="M370 9l8 13 8-12Z" fill="#FFC640"/></g>
<g stroke="#3A2E28" stroke-width="2" stroke-linejoin="round"><rect x="98" y="64" width="86" height="26" rx="10" fill="#FFFDF7"/>
<circle cx="110" cy="66" r="6" fill="#EB684A"/><circle cx="123" cy="62" r="6" fill="#FFC640"/><circle cx="136" cy="66" r="6" fill="#4C9179"/><circle cx="149" cy="62" r="6" fill="#EB684A"/><circle cx="162" cy="66" r="6" fill="#FFC640"/><circle cx="174" cy="62" r="6" fill="#4C9179"/><rect x="98" y="68" width="86" height="22" rx="8" fill="#FFFDF7"/>
<path d="M222 90V44M250 90V44" fill="none"/><path d="M222 54H250M222 64H250M222 74H250" fill="none"/><rect x="216" y="38" width="40" height="7" rx="2" fill="#FFC640"/><path d="M216 38l20-16 20 16Z" fill="#EB684A"/>
<path d="M256 45Q272 48 280 68Q288 86 306 88V94Q280 94 272 72Q266 54 256 52Z" fill="#4C9179"/>
<path d="M78 90h22l-3-18H81Z" fill="#C98F5E"/><path d="M89 72C80 60 76 52 80 44M89 72C92 58 98 52 104 50M89 72c-4-10-10-14-16-14" fill="none" stroke="#2F6E55" stroke-width="3"/></g>
<g stroke="#3A2E28" stroke-width="1.5"><path d="M110 0V16M290 0V16" /><path d="M100 24a10 9 0 0 1 20 0Z" fill="#FFC640"/><path d="M280 24a10 9 0 0 1 20 0Z" fill="#FFC640"/></g></svg>`;
const LOGO = `<svg class="badge" viewBox="0 0 66 66" role="img" aria-label="Maple &amp; Moss logo"><circle cx="33" cy="33" r="30" fill="#FFFDF7" stroke="#5B8C6E" stroke-width="4"/><path d="M33 15c6 7 12 11 12 19a12 12 0 0 1-24 0c0-8 6-12 12-19Z" fill="#5B8C6E"/><path d="M33 26v24" stroke="#FFFDF7" stroke-width="2.4" stroke-linecap="round"/><text x="33" y="58" text-anchor="middle" font-family="Outfit,sans-serif" font-weight="800" font-size="7" fill="#3A2E28">MAPLE&amp;MOSS</text></svg>`;
const NAME = 'Maple &amp; Moss Play Café';
const AREA = 'Midtown';
const close = new Date(); close.setHours(18, 0, 0, 0);
const hoursPill = Date.now() < close.getTime() && new Date().getHours() >= 8 ? 'Open till 6 PM' : new Date().getHours() < 8 ? 'Opens 8 AM' : 'Closed now';
const dayName = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-US', { weekday: 'short' });
const PILLS = `<div class="pills"><span style="background:#FFF1C9">${hoursPill}</span><span style="background:#F1DFCC">Coffee bar</span><span style="background:#CFE3D8">Under-5s area</span></div>`;
// Numbered markers that match the list under the claimed card.
const mk = (n, on) => (on ? `<i class="mk" aria-hidden="true">${n}</i>` : '');
const fam = `<div class="fam"><i aria-hidden="true">R</i><span>The Riveras<small>with Ava &amp; Theo</small></span></div>`;
const nods = `<div class="nods"><span style="background:#F1DFCC">🤔 Might come</span><span style="background:#DCEBDF">🚗 On our way</span></div>`;

const feed = (claimed, marks) => `<div class="pc"><div class="scene${claimed ? '' : ' std'}">${claimed ? HEADER : SCENERY}<span class="rib">HERE NOW</span>${mk(1, marks && claimed)}</div>
  <div class="pb"><div class="tr"><span class="bw">${claimed ? LOGO : CAMP_BADGE}${mk(2, marks && claimed)}</span><div>${claimed ? `<span class="cl">✓ CLAIMED PLACE${mk(3, marks)}</span>` : ''}<strong>${NAME}</strong><small>Here now · until ${until}</small></div></div>
  ${claimed ? `<div class="mrow">${PILLS}${mk(4, marks)}</div><div class="mrow"><span class="cnt">📅 2 upcoming events</span>${mk(5, marks)}</div>` : ''}${fam}${nods}</div></div>`;

const EVENTS = `<div class="evl"><b class="evh">📅 EVENTS FROM ${NAME.toUpperCase()}</b>
  <div class="ev"><b>Toddler story time <span aria-hidden="true">↗</span></b><small>${dayName(1)} · 10 AM to 11 AM</small><span>Free with a play pass. Sign up to save a spot.</span></div>
  <div class="ev"><b>Pajama movie morning <span aria-hidden="true">↗</span></b><small>${dayName(3)} · 9 AM to 10:30 AM</small></div></div>`;
const page = (claimed, marks) => `<div class="pc pg"><div class="scene tall${claimed ? '' : ' std'}">${claimed ? HEADER : SCENERY}${mk(1, marks && claimed)}</div>
  <div class="pgb"><span class="bw big">${claimed ? LOGO : CAMP_BADGE}${mk(2, marks && claimed)}</span>${claimed ? `<span class="cl">✓ CLAIMED PLACE${mk(3, marks)}</span>` : ''}<strong>${NAME}</strong><span class="area">${AREA}</span>
  ${claimed ? `<div class="mrow c">${PILLS}${mk(4, marks)}</div><div class="mrow">${EVENTS}${mk(5, marks)}</div>` : ''}
  <span class="hn">Here now · until ${until}</span><span class="none">No other families here or coming yet</span></div></div>`;

const CARDS = {
  standard: () => feed(false), claimed: () => feed(true, true), 'claimed-hero': () => feed(true, false),
  'standard-page': () => page(false), 'claimed-page': () => page(true, true),
};
const draw = () => document.querySelectorAll('[data-card]').forEach((el) => { el.innerHTML = CARDS[el.dataset.card](); });
draw();
// Feed card / Place page switch above the comparison: both sides change together.
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.view;
  document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  document.querySelectorAll('.vs [data-card]').forEach((el) => { el.dataset.card = el.dataset.card.replace(/-page$/, '') + (v === 'page' ? '-page' : ''); });
  draw();
}));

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
  // whosout.co/holiday: the offer's terms must be accepted at signup.
  const offer = $('soffer');
  if (offer && !offer.checked) { say('Please tick the box to accept the holiday offer terms.'); offer.focus(); return; }
  btn.disabled = true;
  try {
    email = v('se');
    await call('mutation', 'signUp', { business: v('sb'), address: v('sa'), website: v('sw'), name: v('sn'), role: v('sr'), email, phone: v('sp'), nonprofit: $('snp').checked, company: $('sco').value, ...(offer ? { offer: offer.dataset.offer } : {}) });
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
    location.href = '/business/portal/';
  } catch (x) { say(x.message); } finally { btn.disabled = false; }
});
$('snp').addEventListener('change', () => { const np = $('snp').checked; $('swreq').textContent = np ? '(optional)' : '*'; $('domhint').classList.toggle('hide', np); });
$('sback').addEventListener('click', () => { $('fv').classList.add('hide'); $('fs').classList.remove('hide'); say(''); });
})();
