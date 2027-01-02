/* Whosout for schools: the portal for PTO/PTA teams, school staff and room parents.
   Talks to the app's Convex backend (mobile/convex/schools.ts in whosout_app) over Convex's
   HTTP API. Sign-in is the business portal's emailed code and session; the token lives in
   this browser's localStorage under its own key.

   - The team (owner, admin) sees totals only: how many families joined each class, never who.
   - Room parents see the families in the classes they look after, and let families in.
   - Owners pay for a school year on the Plan tab (mobile/convex/schoolBilling.ts), on Stripe's own page.
   - Whosout admins verify or pause school accounts. */
(() => {
'use strict';
const CONVEX = window.WHOSOUT_CONVEX_URL || 'https://expert-donkey-696.convex.cloud';
// The sample (?demo=1, demo.js) answers every call in the browser: no backend, no email, nothing kept.
const DEMO = window.WHOSOUT_DEMO || null;
const memory = () => { const o = {}; return { getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v; }, removeItem: (k) => { delete o[k]; } }; };
const store = DEMO ? memory() : localStorage;
const session = DEMO ? memory() : sessionStorage;
// Opened from the super admin panel (/business/portal/, Schools tab): show that school with the panel's own sign-in, in this
// tab only, so a school sign-in kept in this browser stays as it was. An invite link always uses the school sign-in.
const AS_KEY = 'whosout-school-as';
{
  const u = new URLSearchParams(location.search);
  if (u.get('invite')) session.removeItem(AS_KEY);
  else if (u.get('org')) { session.setItem(AS_KEY, u.get('org')); history.replaceState(null, '', location.pathname); }
}
const AS = session.getItem(AS_KEY);
const KEY = AS ? 'whosout-partner-token' : 'whosout-schools-token';
const PANEL = '/business/portal/#schools';
const GET_URL = 'https://whosout.co/get/?ref=school';

const $ = (id) => document.getElementById(id);
const { esc, day, freeDay, plural, KIND, lastDay, planState, money, ymd, ymdLong } = woSchools; // assets/school-admin.js
const when = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const famFace = window.woFamilyFace; // assets/family-face.js
const CKIND = { class: 'Class', grade: 'Grade', school: 'Whole school' };
const ROLE = { owner: 'Owner', admin: 'Admin', whosout: 'Whosout' };

// view: { t: 'org', id } | { t: 'host', id } | { t: 'admin' }
const S = { token: store.getItem(KEY) || '', me: null, view: null, tab: null, d: null, bill: null, host: null, admin: null, events: null, links: null, editEv: null, editLink: null, impFail: null, invite: null, email: '', flash: '' };

// ---------- Convex HTTP API ----------
async function call(kind, path, args) {
  if (DEMO) return DEMO.call(path, args);
  const res = await fetch(`${CONVEX}/api/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: path.includes(':') ? path : `schools:${path}`, args, format: 'json' }),
  });
  const body = await res.json().catch(() => ({ status: 'error', errorMessage: `HTTP ${res.status}` }));
  if (body.status === 'success') return body.value;
  const msg = typeof body.errorData === 'string' ? body.errorData : 'Something went wrong. Please try again.';
  if (msg === 'SIGNED_OUT') { signedOut(); throw new Error('Please sign in again.'); }
  if (msg === 'NEEDS_TERMS') { if (S.me) S.me.termsAccepted = false; render(); throw new Error('Please agree to the terms first.'); }
  if (msg === 'NEEDS_2FA') { load(); throw new Error('Type the code from your authenticator app first.'); }
  if (body.errorData === undefined) console.error(body.errorMessage);
  throw new Error(msg);
}
const ac = (path, args = {}) => call('action', path, { token: S.token, ...args });
const q = (path, args = {}) => call('query', path, { token: S.token, ...args });
const m = (path, args = {}) => call('mutation', path, { token: S.token, ...args });
const pay = (path, args = {}) => call('action', `schoolBilling:${path}`, { token: S.token, ...args });

function signedOut() {
  store.removeItem(KEY);
  Object.assign(S, { token: '', me: null, d: null, host: null, admin: null, view: null });
  render();
}

// ---------- Loading ----------
const views = () => [
  ...S.me.orgs.filter((o) => o.role !== 'whosout').map((o) => ({ t: 'org', id: o._id, label: o.name })),
  ...S.me.hosting.map((h) => ({ t: 'host', id: h.circleId, label: `${h.name} (room parent)` })),
  ...(S.me.isAdmin ? [{ t: 'admin', id: '', label: 'Whosout: all schools' }] : []),
  ...(S.me.isAdmin ? S.me.orgs.filter((o) => o.role === 'whosout').map((o) => ({ t: 'org', id: o._id, label: `${o.name} (as Whosout)` })) : []),
];
const same = (a, b) => a && b && a.t === b.t && a.id === b.id;

async function load() {
  const pending = session.getItem('whosout-school-invite');
  if (pending && !S.invite) {
    S.invite = await call('query', 'inviteInfo', { invite: pending }).catch(() => null);
    if (S.invite && !$('em').value) $('em').value = S.invite.email;
  }
  if (!S.token) return render();
  try {
    S.me = await q('me');
    if (!S.me) return signedOut();
    if (S.me.secondFactor || !S.me.termsAccepted) return render();
    const invite = session.getItem('whosout-school-invite');
    if (invite) {
      session.removeItem('whosout-school-invite');
      try {
        const r = await m('acceptInvite', { invite });
        S.me = await q('me');
        S.view = r.host ? { t: 'host', id: S.me.hosting.find((h) => h.name === r.name)?.circleId } : { t: 'org', id: r.orgId };
        S.tab = null;
        flash(r.host ? `You’re a room parent for ${r.name}.` : `Welcome to ${r.name}’s team.`, true);
      } catch (e) { flash(e.message); }
    }
    const vs = views();
    if (!S.view && AS) S.view = vs.find((v) => v.t === 'org' && v.id === AS) || null;
    if (!vs.some((v) => same(v, S.view))) S.view = vs[0] || null;
    await refresh();
  } catch (e) { flash(e.message); render(); }
}

async function refresh() {
  const v = S.view;
  S.d = S.host = S.bill = S.events = S.links = null;
  if (v?.t === 'org') {
    // Only owners can see and pay the bill.
    const role = S.me.orgs.find((o) => o._id === v.id)?.role;
    const [d, bill, events, links] = await Promise.all([q('dashboard', { orgId: v.id }), role === 'admin' ? null : q('schoolBilling:billing', { orgId: v.id }), q('schoolEvents:list', { orgId: v.id }), q('schoolEventLinks:list', { orgId: v.id })]);
    if (!same(v, S.view)) return; // switched schools meanwhile
    Object.assign(S, { d, bill, events, links });
  }
  if (v?.t === 'host') {
    const host = await q('hostView', { circleId: v.id });
    const own = host.org && { orgId: host.org._id, circleId: v.id };
    const [events, links] = own ? await Promise.all([q('schoolEvents:list', own), q('schoolEventLinks:list', own)]) : [[], []];
    if (!same(v, S.view)) return;
    Object.assign(S, { host, events, links });
  }
  if (v?.t === 'admin') S.admin = await q('adminOrgs');
  render();
}

// ---------- A class's card ----------
/** The badge on a class: its grade and teacher, like "2L" for Ms. Lee's 2nd grade. */
function crest(name) {
  const grade = /\bpre-?k\b/i.test(name) ? 'PK' : /\bk(indergarten|\d*)\b/i.test(name) ? 'K' : (/\b(\d{1,2})(st|nd|rd|th)\b/i.exec(name) || /\bgrade (\d{1,2})\b/i.exec(name) || [])[1] || '';
  const words = name.replace(/\b(pre-?k|k(indergarten|\d*)|\d\S*|grade|class|the|mrs?|ms|miss|mx|dr|coach)\b\.?/gi, ' ').match(/\p{L}+/gu) || [];
  return (grade ? grade + (words[0] || '').charAt(0) : words.slice(0, 2).map((w) => w.charAt(0)).join('') || name.charAt(0)).toUpperCase();
}
/** Green card on top of a class, the same one whosout.co/pta/ shows. n: how many families are in it. */
const classCard = (c, org, n) => `<div class="cc"><span class="crest" aria-hidden="true">${c.kind === 'school' ? '<img src="/assets/icons/school.svg" alt="" width="34" height="34">' : esc(crest(c.name))}</span><div><h3>${esc(c.name)}</h3><small>${org.pendingApproval ? '' : '<img src="/assets/icons/check.svg" alt="Verified" width="18" height="18">'}<span>${esc(org.name)} · ${plural(n, 'family', 'families').replace(' ', '&nbsp;')}</span></small></div></div>`;
/** Families in a class: round picture and name. A big class folds after 12. */
function famList(list) {
  const row = (f) => `<li>${famFace(f, 36)}<span>${esc(f.name)}</span></li>`;
  const more = list.length - 12;
  if (!list.length) return '<p class="sub" style="margin:0">No families yet.</p>';
  return `<ul class="fams">${list.slice(0, 12).map(row).join('')}</ul>${more > 0 ? `<details><summary>Show ${plural(more, 'more family', 'more families')}</summary><ul class="fams">${list.slice(12).map(row).join('')}</ul></details>` : ''}`;
}

// ---------- Flyers (QR to the App Store page, plus the class code) ----------
function qrSvg(url) {
  if (typeof qrcode !== 'function') return '';
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true, alt: 'QR code: download Whosout' });
}
// Drawn like the posters: one 8.5 × 11 in page per class, with a half-inch white edge home and school printers can't reach.
const FLYER_CSS = `
  @font-face{font-family:Onest;font-weight:100 900;src:url(/assets/fonts/onest-latin-ext.woff2) format("woff2");unicode-range:U+0100-02FF,U+1E00-1EFF}
  @font-face{font-family:Onest;font-weight:100 900;src:url(/assets/fonts/onest-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-206F,U+2122}
  @font-face{font-family:"Winky Sans";font-weight:300 900;src:url(/assets/fonts/winky-sans-latin-ext.woff2) format("woff2");unicode-range:U+0100-02FF,U+1E00-1EFF}
  @font-face{font-family:"Winky Sans";font-weight:300 900;src:url(/assets/fonts/winky-sans-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+2000-206F,U+2122}
  @page{size:8.5in 11in;margin:0}
  *{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font:500 14pt/1.35 Onest,system-ui,sans-serif;color:#1F2A24;background:#fff}
  h1,h2,.code{font-family:"Winky Sans",system-ui,sans-serif;font-weight:800;line-height:1.02}
  .sheet{width:8.5in;height:10.99in;padding:.5in;margin:0 auto;background:#fff;overflow:hidden;break-after:page;break-inside:avoid}
  .sheet:last-of-type{break-after:auto}
  .flyer{position:relative;width:7.5in;height:9.99in;border-radius:.24in;overflow:hidden;background:#FDC33F}
  .flyer>*{position:absolute}
  .wm{left:.45in;top:.43in;width:1.95in}
  .sch{right:.45in;top:.45in;width:4in;text-align:right;font-weight:700;font-size:13pt;line-height:1.25;text-wrap:balance}
  h1{left:.43in;top:1.06in;font-size:63pt;letter-spacing:-.4pt}
  .lead{left:.46in;top:2.92in;font-size:16pt}
  .scene{left:0;top:3.5in;width:7.5in;height:3.2in}
  .hoo{left:2.3in;top:3.02in;width:4.75in;transform:rotate(-15deg)}
  .hill{left:0;top:6.08in;width:7.5in;height:.45in}
  .join{left:0;right:0;bottom:0;height:3.5in;background:#24655D;color:#fff}
  .join>*{position:absolute}
  h2{width:3.9in;margin-bottom:.13in;color:#FDC33F;font-size:32pt;text-wrap:balance}
  .qr{left:.45in;top:.45in;width:2.4in;height:2.4in;background:#fff;border-radius:.2in;padding:.06in}.qr svg{display:block;width:100%;height:100%}
  .site{left:.45in;width:2.4in;top:2.97in;text-align:center;font-weight:700;font-size:13pt}
  .steps{left:3.2in;top:0;bottom:0;width:3.9in;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;font-size:13pt;line-height:1.3}
  .code{display:inline-block;background:#fff;color:#1F2A24;border-radius:.14in;font-size:40pt;letter-spacing:5pt;padding:.08in .17in .08in .24in;margin:.07in 0 .11in}
  .fine{font-size:11pt;color:#DCEBDD}
  @media screen{body{background:#EEF2EA}.sheet{margin:.25in auto}}`;
// Hoo leans out from behind the front hill.
const SCENE = `<svg class="scene" viewBox="0 0 750 320" preserveAspectRatio="none" aria-hidden="true"><circle cx="455" cy="320" r="290" fill="#F9AE1C"/><path d="M0 190Q375 90 750 190V320H0Z" fill="#B7D28B"/></svg>
    <img class="hoo" src="/assets/hoo-wave.svg" alt=""><svg class="hill" viewBox="0 0 750 70" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50Q375 -40 750 50V70H0Z" fill="#74B27E"/></svg>`;
function printFlyers(list, school) {
  const qr = qrSvg(GET_URL);
  const page = (c) => `<section class="sheet"><div class="flyer">
    <img class="wm" src="/assets/brand/wordmark.svg" alt="Whosout"><p class="sch">${esc(school)}</p>
    <h1>Who’s out<br>after school?</h1><p class="lead">Tell other parents where you’re taking the kids.<br>Whoever’s free can come along, and nobody has to.</p>
    ${SCENE}
    <div class="join"><div class="qr">${qr}</div><p class="site">whosout.co</p>
    <div class="steps"><h2>${esc(c.name)}</h2><p><b>Scan to get Whosout</b>, free on iPhone.<br>Then open <b>Circles</b> and type this code:</p><p class="code">${esc(c.code)}</p>
    <p class="fine">A room parent lets you in. Only this circle sees<br>your Pings. The school never sees who joined.</p></div></div></div></section>`;
  const w = window.open('', '_blank');
  if (!w) { flash('Your browser blocked the flyer window. Allow pop-ups for whosout.co and try again.'); return; }
  // Long class names shrink to one line, then wrap to two. Print waits for the fonts and drawings.
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Whosout flyers: ${esc(school)}</title><style>${FLYER_CSS}</style></head><body>${list.map(page).join('')}
  <script>addEventListener('load',()=>document.fonts.ready.then(()=>{
    document.querySelectorAll('h2').forEach((h)=>{let s=32;h.style.whiteSpace='nowrap';while(h.scrollWidth>h.clientWidth&&s>22)h.style.fontSize=--s+'pt';
      if(h.scrollWidth>h.clientWidth){h.style.whiteSpace='';h.style.overflowWrap='anywhere';while(h.offsetHeight>76&&s>12)h.style.fontSize=--s+'pt'}});
    setTimeout(()=>print(),200)}))<\/script></body></html>`);
  w.document.close();
}

// ---------- Free time ----------
/** What free time is worth: the normal price beside $0, and Plus for the families who have it (a total, never who). */
function giftPanel(o) {
  const n = S.d.totals.families;
  const price = o.size === 'large' ? '$750' : o.size === 'small' ? '$299' : '$299 or $750';
  // Plus is priced by the month; lead with the year, like the school price beside it.
  const have = o.plusOn && n ? n : 1;
  const plus = (months) => (have * 5.99 * months).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  return `<div class="panel"><h3>Our gift to your school</h3><div class="stats three" style="margin-top:10px">
    <div class="stat"><b>${price}</b><span>normal price for a school year${o.size ? '' : ', by school size'}</span></div>
    <div class="stat"><b>$0</b><span>you pay${o.freeUntil ? ` until ${freeDay(o.freeUntil)}` : ''}</span></div>
    <div class="stat"><b>${plus(12)}</b><span>a year of Plus for ${o.plusOn && n ? `your ${plural(n, 'family', 'families')}` : 'each family who joins'}</span><small style="font-size:12.5px;color:var(--soft)">${plus(1)} a month</small></div></div>
    <p class="sub" style="margin:12px 0 0">Plus will be $5.99 a month per family when it goes on sale. Your families don’t pay for it. No card needed and nothing renews.${o.freeUntil ? ' We’ll email you two weeks before it ends.' : ''}</p></div>`;
}
/** "Free until June 30, 2027. ...", or that it ended; empty when Whosout set no end date. */
function freeNote(o) {
  if (o.freeEnded) return `<div class="panel pend"><h3>Your free time has ended</h3><p class="sub" style="margin-bottom:0">We haven’t charged you anything. Class codes don’t take new families now, and families already in stay. ${o.plusOn ? '' : 'Whosout Plus is off for your families. '}To keep going, an owner can pay for a school year on the Plan tab.</p></div>`;
  if (o.freeUntil || o.comped) return giftPanel(o);
  return '';
}
// ---------- The school year ----------
function planNote(o) {
  const st = planState(o);
  const go = isOwner() ? '<div class="acts"><button class="btn" data-tab="plan">See your plan</button></div>' : '<p class="sub" style="margin:8px 0 0">An owner can do this on the Plan tab.</p>';
  if (o.freeMonths && st !== 'paid') return `<div class="note ok" style="margin:0 0 16px">Free for <b>${plural(o.freeMonths, 'month', 'months')}</b>. It starts, and Whosout Plus turns on for your families, when the invited owner accepts.</div>`;
  if (st === 'paid') return `<div class="note ok" style="margin:0 0 16px">Paid through <b>${lastDay(o.paidUntil)}</b>. Every family a room parent lets in has Whosout Plus.</div>`;
  if (st === 'upcoming') return `<div class="note ok" style="margin:0 0 16px">Paid. Your school year starts <b>${freeDay(o.paidFrom)}</b>, and Whosout Plus turns on for your families that day.</div>`;
  if (o.paidEnded) return `<div class="panel pend"><h3>Your school year has ended</h3><p class="sub" style="margin-bottom:0">Class codes don’t take new families now and Whosout Plus is off. Families already in stay, and we haven’t charged you again.</p>${go}</div>`;
  if (st === 'unpaid' && !o.pendingApproval && !o.paused) return `<div class="panel pend"><h3>Turn on Whosout Plus for your families</h3><p class="sub" style="margin-bottom:0">Pay for your school year and every family in your circles has Plus, with no codes to hand out. New families get it the moment a room parent lets them in.</p>${go}</div>`;
  return '';
}
/** Close this year's classes on one date. The whole-school circle carries on from year to year. */
const yearClasses = (d) => d.classes.filter((c) => c.kind !== 'school');
function yearEnd(d) {
  const list = yearClasses(d);
  if (!list.length) return '';
  const aug = new Date(); aug.setMonth(7, 1); // August 1, or next year's when that's under two weeks away
  if (aug - Date.now() < 16 * 86400000) aug.setFullYear(aug.getFullYear() + 1);
  const left = list.filter((c) => !c.closesAt);
  return `<div class="panel"><h3>Get ready for a new school year</h3><p class="sub">Pick the last day for this year’s classes. They stay together until then, so families can meet up all summer. Two weeks before, families hear about it and can keep their group going as their own circle. Your whole-school circle stays open. You can add next year’s classes any time.</p>
    <form id="fz"><label for="zd">Last day for ${left.length === list.length || !left.length ? `all ${plural(list.length, 'class', 'classes')}` : `the ${plural(left.length, 'class', 'classes')} with no last day yet`}</label><div class="row"><input id="zd" type="date" required min="${ymd(Date.now() + 14 * 86400000)}" value="${ymd(+aug)}" style="flex:0 1 200px"><button class="btn" style="flex:none">${left.length ? 'Set last day' : 'Change last day'}</button></div></form></div>`;
}
const PAY_STATUS = { requested: ['y', 'Invoice on its way'], processing: ['y', 'Bank transfer clearing'], failed: ['r', 'Didn’t go through'], paid: ['g', 'Paid'] };
/** The size picked on whosout.co/pta, kept until the school is verified and pays. */
const SIZE_KEY = 'whosout-school-size';
const SIZE = { small: 'under 300 families, $299 a school year', large: '300 families or more, $750 a school year' };
const pickedSize = () => (SIZE[store.getItem(SIZE_KEY)] ? store.getItem(SIZE_KEY) : null);

// ---------- Views ----------
const isOwner = () => S.d && S.d.me.role !== 'admin';
const TABS_ORG = [['overview', 'Overview'], ['classes', 'Classes'], ['events', 'Events'], ['team', 'Team'], ['plan', 'Plan'], ['account', 'Account'], ['activity', 'Activity']];

const V = {
  overview() {
    const d = S.d, t = d.totals;
    const next = [];
    if (!t.classes) next.push('Add your classes on the Classes tab. One circle per class (or grade).');
    if (t.withoutHost) next.push(`${plural(t.withoutHost, 'class has', 'classes have')} no room parent yet. Families can ask to join, but nobody can let them in.`);
    if (t.classes && !d.org.pendingApproval && !d.org.freeEnded && !d.org.paidEnded && !d.org.paused) next.push('Share each class’s code: print the flyers on the Classes tab for folders, newsletters and pickup.');
    return `<div class="panel"><h2>${esc(d.org.name)}</h2><p class="sub">${esc(KIND[d.org.kind])} · ${esc(d.org.school)} · ${esc(d.org.city)}</p>
      <div class="stats four">
        <div class="stat"><b>${t.families}</b><span>families joined</span></div>
        <div class="stat"><b>${t.classes}</b><span>classes</span></div>
        <div class="stat"><b>${t.pending}</b><span>waiting to be let in</span></div>
        <div class="stat"><b>${t.withoutHost}</b><span>classes with no room parent</span></div>
      </div>
      <p class="sub" style="margin-top:12px">Totals only. Your team never sees which families joined, their kids or their Pings. Room parents see their own class.</p></div>
      <p class="sub" style="margin:0 0 16px;text-align:center">New here? <a href="/guide/pto/" target="_blank" rel="noopener">Watch the setup walkthrough</a>, and send your room parents <a href="/guide/room-parents/" target="_blank" rel="noopener">theirs</a>.</p>
      ${next.length ? `<div class="panel"><h3>Next steps</h3><ul style="margin:8px 0 0;padding-left:1.2em">${next.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
  },
  classes() {
    const d = S.d;
    const list = d.classes.map((c) => `<div class="cls">${classCard(c, d.org, c.families)}
      <div class="meta"><span>Code <b class="code" style="font-size:20px;letter-spacing:3px">${esc(c.code)}</b></span><span class="tags"><span class="tag">${CKIND[c.kind]}</span>${c.pending ? `<span class="tag y">${c.pending} waiting</span>` : ''}${c.hosts.length ? '' : '<span class="tag r">No room parent</span>'}${c.closesAt ? `<span class="tag y">Open through ${lastDay(c.closesAt)}</span>` : ''}</span></div>
      ${c.familyList ? `<div><small style="color:var(--soft);font-weight:700">FAMILIES</small>${famList(c.familyList)}</div>` : ''}
      <div><small style="color:var(--soft);font-weight:700">ROOM PARENTS</small><div class="hosts">${c.hosts.map((h) => `<span class="chip">${esc(h.name || h.email)}<button title="Remove ${esc(h.email)}" aria-label="Remove ${esc(h.email)} as room parent" data-act="rmHost" data-id="${h._id}">×</button></span>`).join('')}${c.hostInvites.map((i) => `<span class="chip" style="border-style:dashed">${esc(i.email)} · invited<button title="Resend" aria-label="Resend invite to ${esc(i.email)}" data-act="resend" data-id="${i._id}"><img src="/assets/icons/repeat.svg" alt="" width="18" height="18" style="vertical-align:middle"></button><button title="Cancel" aria-label="Cancel invite to ${esc(i.email)}" data-act="cancelInv" data-id="${i._id}">×</button></span>`).join('')}${c.hosts.length + c.hostInvites.length ? '' : '<span class="sub" style="margin:0">None yet.</span>'}</div></div>
      <form class="row" data-form="host" data-id="${c._id}"><input type="email" required placeholder="Room parent’s email" aria-label="Invite a room parent for ${esc(c.name)}"><button class="btn sm" style="flex:none">Invite room parent</button></form>
      <div class="acts" style="margin-top:0"><button class="btn sm ghost" data-act="flyer" data-id="${c._id}">Print flyer</button><button class="btn sm ghost" data-act="rename" data-id="${c._id}">Rename</button><button class="btn sm ghost" data-act="newCode" data-id="${c._id}">New code</button>${c.closesAt ? `<button class="btn sm ghost" data-act="stayOpen" data-id="${c._id}">Don’t close it</button>` : ''}<button class="btn sm ghost warn" style="color:#fff" data-act="removeClass" data-id="${c._id}">Remove</button></div></div>`).join('');
    return `${d.org.pendingApproval ? '<div class="panel pend"><h3>Class codes start working once you’re verified</h3><p class="sub" style="margin-bottom:0">Set up classes and invite room parents now. We’ll email you when it’s done.</p></div>' : ''}
      <div class="panel"><h2>Classes</h2><p class="sub">Each class is a circle in the app. Families type its code to ask to join, and the class’s room parents let them in. Class names only, never student names.</p>
      <form id="fc"><label for="cn">Add classes, one per line</label><textarea id="cn" maxlength="2400" placeholder="Ms. Lee’s 2nd grade&#10;Mr. Kim’s Kindergarten"></textarea>
      <div class="row"><div><label for="ck">Each one is a</label><select id="ck"><option value="class">Class</option><option value="grade">Grade</option><option value="school">Whole school</option></select></div><button class="btn" style="flex:none">Add</button></div></form></div>
      <div class="panel"><div class="row" style="align-items:center"><h3>${plural(d.classes.length, 'class', 'classes')}</h3>${d.classes.length ? '<button class="btn sm ghost" style="flex:none" data-act="flyerAll">Print all flyers</button>' : ''}</div>
      <div class="list" style="margin-top:12px">${list || '<p class="sub">No classes yet.</p>'}</div></div>${yearEnd(d)}`;
  },
  events: () => eventsPanel(),
  team() {
    const d = S.d, own = isOwner();
    const rows = d.team.map((x) => `<tr><td>${esc(x.name || '')}<br><small style="color:var(--soft)">${esc(x.email)}</small></td><td>${own ? `<select data-act="role" data-id="${x._id}" aria-label="Role for ${esc(x.email)}"><option value="owner" ${x.role === 'owner' ? 'selected' : ''}>Owner</option><option value="admin" ${x.role === 'admin' ? 'selected' : ''}>Admin</option></select>` : ROLE[x.role]}</td><td>${own || x.email === d.me.email ? `<button class="btn sm ghost" data-act="rmMember" data-id="${x._id}" data-self="${x.email === d.me.email ? 1 : 0}">${x.email === d.me.email ? 'Leave' : 'Remove'}</button>` : ''}</td></tr>`).join('');
    return `<div class="panel"><h2>Team</h2><p class="sub">Owners and admins add classes and room parents and see totals. Owners also manage the team and account details. Room parents are on the Classes tab.</p>
      <table><thead><tr><th>Person</th><th>Role</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      ${d.invites.length ? `<h3 style="margin-top:16px">Invited</h3><div class="list" style="margin-top:8px">${d.invites.map((i) => `<div class="item"><div><b>${esc(i.email)}</b><small>${ROLE[i.role]} · invited by ${esc(i.invitedBy)} · expires ${day(i.expiresAt)}</small></div>${own ? `<div class="acts" style="margin:0"><button class="btn sm ghost" data-act="resend" data-id="${i._id}">Resend</button><button class="btn sm ghost" data-act="cancelInv" data-id="${i._id}">Cancel</button></div>` : ''}</div>`).join('')}</div>` : ''}
      ${own ? `<form id="fi"><label for="ie">Invite someone</label><div class="row"><input id="ie" type="email" required placeholder="Email"><select id="ir" style="flex:0 1 140px" aria-label="Role"><option value="admin">Admin</option><option value="owner">Owner</option></select><button class="btn" style="flex:none">Invite</button></div></form>` : ''}</div>`;
  },
  plan() {
    const o = S.d.org, b = S.bill, st = planState(o), now = Date.now();
    if (!b) return '';
    const renewing = o.paidUntil > now;
    const early = renewing && now < b.renewOpensAt;
    const waiting = b.payments.find((p) => p.status === 'processing' && now - p.at < 10 * 86400000);
    const asked = b.payments.find((p) => p.status === 'requested');
    const offer = o.pendingApproval && o.offerThrough;
    const now1 = st === 'paid' ? `Paid through <b>${lastDay(o.paidUntil)}</b>. It doesn’t renew by itself; we’ll email you a month before it ends.`
      : st === 'upcoming' ? `Paid. Your school year runs <b>${freeDay(o.paidFrom)}</b> through <b>${lastDay(o.paidUntil)}</b>.`
      : st === 'free' ? (o.freeUntil ? `Free until <b>${freeDay(o.freeUntil)}</b>. No card needed and nothing renews.` : 'Whosout covers your school. There’s nothing to pay.')
      : o.freeMonths ? `Free for <b>${plural(o.freeMonths, 'month', 'months')}</b>, starting when the invited owner accepts. No card needed and nothing renews.`
      : offer ? `You signed up during our winter break offer: <b>$0 through ${ymdLong(o.offerThrough)}</b>, instead of ${o.size === 'large' ? '$750' : o.size === 'small' ? '$299' : '$299 or $750, by school size,'} a school year. It starts once we’ve verified you. No card needed and nothing renews.`
      : st === 'ended' ? 'Your last plan has ended. Class codes don’t take new families until you pay for a school year.' : 'Not paid yet.';
    const plus = offer ? 'Once you’re verified, every family a room parent lets in gets Whosout Plus by itself.'
      : o.pendingApproval ? 'Once you’re verified and paid, every family a room parent lets in gets Whosout Plus by itself.'
      : o.plusOn ? 'Whosout Plus is on for every family in your circles. It turns on the moment a room parent lets a family in, and off if they leave. Nobody types a code.'
      : st === 'upcoming' ? `Whosout Plus turns on for every family in your circles on ${freeDay(o.paidFrom)}.` : 'Whosout Plus is off for your families. It turns on by itself for everyone in your circles once you pay.';
    const size = asked?.size || b.payments[0]?.size || o.size || pickedSize() || 'small';
    const start = renewing ? b.nextStart : asked && asked.startOn >= ymd(now) ? asked.startOn : ymd(o.freeUntil > now ? o.freeUntil + 3600000 : now);
    const online = b.prices.some((p) => p.online);
    const max = new Date(now); max.setFullYear(max.getFullYear() + 1);
    const form = offer ? ''
      : o.pendingApproval ? '<div class="panel"><h3>Pay once you’re verified</h3><p class="sub" style="margin-bottom:0">We take payment only after we’ve checked it’s really you. We’ll email you, and then you can pay here by card or ask for an invoice.</p></div>'
      : o.paused || early || (st === 'free' && !o.freeUntil) ? ''
      : waiting ? '<div class="panel pend"><h3>Your bank transfer is clearing</h3><p class="sub" style="margin-bottom:0">That can take a few business days. We’ll email you when it’s done.</p></div>'
      : `<div class="panel"><h2>${renewing ? 'Pay for your next school year' : 'Pay for your school year'}</h2><p class="sub">One payment covers 12 months from the date you pick, and never renews by itself. Everything is included: unlimited class circles, room parents, flyers, and Plus for every family in your circles.</p>
      <form id="fp"><fieldset><label for="p_size">Families at your school</label><select id="p_size">${b.prices.map((p) => `<option value="${p.size}" ${p.size === size ? 'selected' : ''}>${esc(p.label)}: ${money(p.amountCents)}</option>`).join('')}</select>
      <p class="sub" style="margin:4px 0 0">Count every family at the school, not just the ones who join.</p>
      ${renewing ? `<p style="margin:12px 0 0">It starts <b>${ymdLong(start)}</b>, right after this one.</p><input type="hidden" id="p_start" value="${start}">` : `<label for="p_start">Start date</label><input id="p_start" type="date" required min="${ymd(now)}" max="${ymd(max)}" value="${start}"><p class="sub" style="margin:4px 0 0">Like today, the first day of school, or when your PTA’s year begins.</p>`}
      ${online ? '<div class="acts"><button class="btn">Pay online</button></div><p class="sub" style="margin:8px 0 0">You’ll pay on Stripe’s secure page and get a receipt for your books. We never see your card number.</p>' : ''}
      <details style="margin-top:14px" ${online ? '' : 'open'}><summary>${online ? 'Rather have an invoice?' : 'Get an invoice'}</summary><p class="sub" style="margin:8px 0 0">We’ll email one your treasurer can pay by bank transfer or check. Your school year starts once it’s paid.</p>${asked ? `<p class="sub" style="margin:8px 0 0">You asked for one on ${day(asked.at)}. Asking again replaces it.</p>` : ''}
      <label for="p_note">Anything it should say (optional)</label><input id="p_note" maxlength="300" placeholder="Treasurer’s email, PO number"><div class="acts"><button class="btn ghost" type="button" data-act="invoice">Ask for an invoice</button></div></details></fieldset></form></div>`;
    const rows = b.payments.map((p) => `<div class="item org"><div><b>${money(p.amountCents)}</b> <span class="tag ${PAY_STATUS[p.status][0]}">${PAY_STATUS[p.status][1]}</span><small>${p.from ? `${freeDay(p.from)} through ${lastDay(p.until)}` : `School year from ${ymdLong(p.startOn)}`}</small></div>${p.receiptUrl ? `<a class="btn sm ghost" href="${esc(p.receiptUrl)}" target="_blank" rel="noopener">Receipt</a>` : ''}</div>`).join('');
    return `<div class="panel"><h2>Plan</h2><p style="margin:8px 0 0">${now1}</p><p class="sub" style="margin-bottom:0">${plus}</p>${early ? `<p class="sub" style="margin-bottom:0">You can pay for the next school year from ${freeDay(b.renewOpensAt)}.</p>` : ''}</div>${form}
      ${rows ? `<div class="panel"><h3>Payments</h3><div class="list" style="margin-top:10px">${rows}</div></div>` : ''}`;
  },
  account() {
    const o = S.d.org, own = isOwner();
    return `<div class="panel"><h2>Account</h2><p class="sub">How your group shows to families on class circles.</p>
      <form id="fo"><fieldset ${own ? '' : 'disabled'}><label for="on">Group name</label><input id="on" maxlength="60" value="${esc(o.name)}">
      <div class="row"><div><label for="osch">School</label><input id="osch" maxlength="60" value="${esc(o.school)}"></div><div><label for="oc">City</label><input id="oc" maxlength="60" value="${esc(o.city)}"></div></div>
      <label for="ow">Website</label><input id="ow" maxlength="120" value="${esc(o.website)}">
      ${own ? '<div class="acts"><button class="btn">Save</button></div>' : '<p class="sub">Only an owner can change these.</p>'}</fieldset></form></div>
      ${!S.me.name && S.d.me.role !== 'whosout' ? nameForm() : ''}`;
  },
  activity() {
    return `<div class="panel"><h2>Activity</h2><p class="sub">Who changed what. It never names a family.</p><ul class="log">${S.d.log.map((l) => `<li><time>${when(l.at)}</time><b>${esc(l.actor)}</b> ${esc(l.action)}</li>`).join('') || '<li>Nothing yet.</li>'}</ul></div>`;
  },
};

const nameForm = () => `<div class="panel"><form id="fy"><label for="yn">Your name, so your team knows who did what</label><div class="row"><input id="yn" maxlength="40" required placeholder="First and last name"><button class="btn" style="flex:none">Save</button></div></form></div>`;

// ---------- Events (mobile/convex/schoolEvents.ts) ----------
const localYmd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const localHm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const evTime = (e) => {
  const opt = { weekday: 'short', month: 'short', day: 'numeric' }, time = { hour: 'numeric', minute: '2-digit' }, s = new Date(e.startsAt), to = new Date(e.endsAt);
  const day1 = s.toLocaleDateString('en-US', opt), allDay = localHm(s) === '00:00' && localHm(to) === '00:00';
  const last = new Date(allDay ? e.endsAt - 1 : e.endsAt).toLocaleDateString('en-US', opt);
  if (allDay) return day1 === last ? `${day1}, all day` : `${day1} to ${last}`;
  return `${s.toLocaleString('en-US', { ...opt, ...time })} to ${to.toLocaleString('en-US', day1 === last ? time : { ...opt, ...time })}`;
};
// ---------- Who can see an event, or what a link brings in ----------
const pickable = () => S.d.classes.filter((c) => c.kind !== 'school');
/** The choice: every family at the school, or the classes ticked. ids: what it's set to now. */
function whoField(id, ids = []) {
  const classes = pickable(), some = ids.length > 0;
  return `<label for="${id}">Who can see ${id === 'ew' ? 'it' : 'them'}</label><select id="${id}" data-who><option value="">Every family at the school</option>${classes.length ? `<option value="pick" ${some ? 'selected' : ''}>Only the classes I pick</option>` : ''}</select>
    <fieldset id="${id}c" class="${some ? '' : 'hide'}" style="border:0;margin:10px 0 0;padding:0;max-height:240px;overflow:auto"><legend class="sub" style="padding:0">Tick each class whose families should see ${id === 'ew' ? 'it' : 'them'}.</legend>${classes.map((c) => `<label style="display:flex;gap:10px;align-items:center;font-weight:700;margin:8px 0 0"><input type="checkbox" value="${c._id}" ${ids.includes(c._id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</fieldset>`;
}
/** What was picked. Never lets "only some classes" with none ticked turn into the whole school. */
function readWho(id) {
  if (S.view.t === 'host') return [S.view.id];
  if (!$(id).value) return [];
  const ids = [...document.querySelectorAll(`#${id}c input:checked`)].map((x) => x.value);
  if (!ids.length) throw new Error('Tick at least one class, or choose every family at the school.');
  return ids;
}
const forWhom = ({ circleIds: ids }) => (!ids.length ? 'Whole school' : ids.length > 3 ? `${ids.length} classes` : ids.map((x) => S.d.classes.find((c) => c._id === x)?.name).filter(Boolean).join(', '));

// ---------- Importing events from a link (convex/schoolEventLinks.ts) ----------
const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : when(ms); };
const shortUrl = (u) => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
const pubTick = (id, on) => `<label style="display:flex;gap:10px;align-items:center;font-weight:700"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>Publish new events right away</label><p class="sub" style="margin:4px 0 0">Leave this off to get new events as drafts. No family sees a draft until you publish it.</p>`;
function importPanel(host, H) {
  const fail = S.impFail;
  const rows = S.links.map((l) => l._id === S.editLink
    ? `<form id="fl" class="item" style="display:block"><b style="overflow-wrap:anywhere">${esc(shortUrl(l.url))}</b>${host ? '' : whoField('lw', l.circleIds)}${pubTick('lap2', l.autoPublish)}<div class="acts"><button class="btn sm">Save changes</button><button type="button" class="btn sm ghost" data-act="cancelLink">Cancel</button></div><div id="flErr" role="alert"></div></form>`
    : `<div class="item"><div style="min-width:0"><b style="overflow-wrap:anywhere">${esc(shortUrl(l.url))}${host ? '' : ` <span class="tag">${esc(forWhom(l))}</span>`}</b><small>${l.lastCheckedAt ? `Checked ${esc(ago(l.lastCheckedAt))}` : 'Not checked yet'}${l.lastFound != null ? ` · ${plural(l.lastFound, 'upcoming event', 'upcoming events')}` : ''} · New events ${l.autoPublish ? 'go live at once' : 'arrive as drafts'}</small>${l.lastError ? `<small style="display:block;color:#B3261E">${esc(l.lastError)}</small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm ghost" data-act="checkLink" data-id="${l._id}">Check now</button><button class="btn sm ghost" data-act="editLink" data-id="${l._id}">Change</button><button class="btn sm ghost" data-act="rmLink" data-id="${l._id}">Remove</button></div></div>`).join('');
  const form = `<form id="fimp"><label for="lu">${S.links.length ? 'Add another link' : 'Calendar or events page link'}</label><input id="lu" type="url" inputmode="url" maxlength="500" required placeholder="https://yourschool.org/calendar" value="${esc(fail?.url)}">
    ${host ? '' : whoField('iw', fail?.circleIds)}${pubTick('lap', fail?.autoPublish)}
    <div class="acts"><button class="btn">Import events</button></div><div id="fimpErr" role="alert"></div></form>`;
  const ask = fail ? `<div class="note err"><b>${esc(fail.message)}</b><br>We can read calendar links (iCal or Google Calendar) and pages with built-in event data. If your calendar isn’t one of those, ask us and we’ll look at adding it.</div>
    <form id="fir"><label for="irn">Anything we should know? (optional)</label><input id="irn" maxlength="500" placeholder="Our calendar is made with…"><div class="acts"><button class="btn">Ask us to add it</button><button type="button" class="btn ghost" data-act="impClear">Never mind</button></div></form>` : '';
  return `<div class="panel"><${H}>Import from your calendar</${H}><p class="sub">Paste a link to ${host ? 'your class’s' : 'your school’s or PTO’s'} calendar or events page. We bring in what’s coming up and check for changes every morning. ${host ? `Only families in ${esc(host.circle.name)} see what comes in.` : 'Only the families you choose see what comes in, and our checks never change that.'}</p>${rows ? `<div class="list" style="margin-top:10px">${rows}</div>` : ''}${form}${ask}</div>`;
}
const checkedText = (r) => {
  const parts = [r.added && `${r.added} new`, r.updated && `${r.updated} changed`, r.removed && `${r.removed} removed`].filter(Boolean);
  return parts.length ? `Checked: ${parts.join(', ')}.` : 'Checked. Everything is up to date.';
};

/** The team sees and adds events for the whole school or any class; a room parent, for their class. */
function eventsPanel() {
  const host = S.view.t === 'host' ? S.host : null;
  const school = host ? host.org.school : S.d.org.school;
  const closed = host ? host.org.closed : S.d.org.paused || S.d.org.freeEnded || S.d.org.paidEnded;
  const ed = S.events.find((e) => e._id === S.editEv);
  const H = host ? 'h3' : 'h2';
  const rows = S.events.map((e) => `<div class="item"><div><b>${esc(e.title)}${!host ? ` <span class="tag">${esc(forWhom(e))}</span>` : e.canEdit ? '' : ' <span class="tag">With other classes</span>'}${e.draft ? ' <span class="tag y">Draft</span>' : ''}${e.imported ? ` <span class="tag" title="${e.edited ? 'You changed it here, so daily checks leave it alone' : 'From your calendar. Daily checks keep it up to date'}">${e.edited ? 'Imported, edited' : 'Imported'}</span>` : ''}</b><small>${evTime(e)}${woEvent.line(e) ? ' · ' + woEvent.line(e) : ''}${e.note ? ' · ' + esc(e.note) : ''}</small></div>${e.canEdit ? `<div class="acts" style="margin:0">${e.draft ? `<button class="btn sm" data-act="pubEvent" data-id="${e._id}">Publish</button>` : ''}<button class="btn sm ghost" data-act="editEvent" data-id="${e._id}">Edit</button><button class="btn sm ghost" data-act="rmEvent" data-id="${e._id}">Delete</button></div>` : ''}</div>`).join('');
  const form = closed && !ed ? '<p class="sub" style="margin-top:12px">You can’t add events while the account isn’t active.</p>'
    : `<form id="fe" style="margin-top:14px"><h3>${ed ? `Edit “${esc(ed.title)}”` : 'Add an event'}</h3><label for="et">Title</label><input id="et" required maxlength="50" placeholder="${host ? 'After-school playground hour' : 'Spring book fair night'}" value="${esc(ed?.title)}">
    ${host ? '' : whoField('ew', ed?.circleIds)}
    <div class="row"><div><label for="ed">Date</label><input type="date" id="ed" required value="${localYmd(ed ? ed.startsAt : Date.now())}"></div><div><label for="es">Starts</label><input type="time" id="es" required value="${ed ? localHm(ed.startsAt) : '15:15'}"></div><div><label for="ee">Ends</label><input type="time" id="ee" required value="${ed ? localHm(ed.endsAt) : '16:15'}"></div></div>
    <label for="en">One line for families (optional)</label><input id="en" maxlength="80" placeholder="Bring a snack. Brothers and sisters welcome." value="${esc(ed?.note)}">
    ${woEvent.fields(ed, { label: 'Where (optional)', example: school })}
    <label for="el">Link (optional)</label><input id="el" type="url" inputmode="url" maxlength="300" placeholder="Sign-ups or details" value="${esc(ed?.link)}">
    <div class="acts"><button class="btn">${ed ? 'Save changes' : 'Add event'}</button>${ed ? '<button type="button" class="btn ghost" data-act="cancelEdit">Cancel</button>' : ''}</div><div id="feErr" role="alert"></div></form>`;
  const drafts = S.events.filter((e) => e.draft && e.canEdit).length;
  return `${closed ? '' : importPanel(host, H)}<div class="panel"><${H}>Events</${H}><p class="sub">${host ? `Only families in ${esc(host.circle.name)} see these, in the app’s Events tab.` : 'These show in the app’s Events tab, only to families in your school’s circles, or only to the classes you pick. Nobody else on Whosout sees them. Room parents can add events for their own class.'} Please don’t name any children.</p>
    ${drafts > 1 ? `<div class="acts"><button class="btn sm" data-act="pubDrafts" data-n="${drafts}">Publish all ${drafts} drafts</button></div>` : ''}<div class="list" style="margin-top:10px">${rows || '<p class="sub">No upcoming events.</p>'}</div>${form}</div>`;
}

function hostPage() {
  const h = S.host;
  const reqs = h.requests.map((r) => `<div class="req"><div><b>${esc(r.family)}</b><small style="display:block">Asked by ${esc(r.askedBy)} · ${when(r.at)}${r.grownUps.length > 1 ? ` · Grown-ups: ${esc(r.grownUps.join(', '))}` : ''}${r.kids.length ? ` · Kids: ${esc(r.kids.join(', '))}` : ''}</small></div><div class="acts" style="margin:0"><button class="btn sm" data-act="approve" data-id="${r._id}">Let in</button><button class="btn sm ghost" data-act="decline" data-id="${r._id}">Decline</button></div></div>`).join('');
  const fams = h.families.map((f) => `<div class="item"><div class="famrow">${famFace(f)}<div><b>${esc(f.name)}</b><small>${esc(f.grownUps.join(', '))}${f.grownUps.length ? ' · ' : ''}joined ${day(f.joinedAt)}</small></div></div><button class="btn sm ghost" data-act="rmFamily" data-id="${f.familyId}" data-name="${esc(f.name)}">Remove</button></div>`).join('');
  const me = h.hosts.find((x) => x.isMe);
  return `${h.org && h.org.closed ? '<div class="panel pend"><h3>Not taking new families</h3><p class="sub" style="margin-bottom:0">The class code is off right now. Families already in stay, and you can still answer the ones waiting below.</p></div>' : h.org && !h.org.open ? '<div class="panel pend"><h3>Not open yet</h3><p class="sub" style="margin-bottom:0">The class code starts working once Whosout has checked the school’s account.</p></div>' : ''}
    <div class="panel"><h2>${esc(h.circle.name)}</h2><p class="sub">${h.org ? `${esc(h.org.school)} · ${esc(h.org.name)}` : ''}</p>
    <div class="meta"><span>Class code <b class="code">${esc(h.circle.code)}</b></span></div>
    <div class="acts"><button class="btn sm ghost" data-act="hostFlyer">Print flyer</button><button class="btn sm ghost" data-act="hostNewCode">New code</button></div>
    <p class="sub" style="margin-top:10px">Families type this code in the Whosout app to ask to join. Let in families you know are from the class. Made a new code? The old one stops working, and families already in stay.</p></div>
    <div class="panel"><h3>Waiting to join (${h.requests.length})</h3><div class="list" style="margin-top:10px">${reqs || '<p class="sub">Nobody waiting.</p>'}</div>
    <p class="sub" style="margin-top:10px">Not sure? Ask in the class group chat or at pickup before letting a family in. Declining doesn’t tell them who declined. You can do this in the Whosout app too: Circles tab, <b>I’m a room parent</b>. <a href="/guide/room-parents/" target="_blank" rel="noopener">See the walkthrough</a>.</p></div>
    <div class="panel"><h3>In the class (${h.families.length})</h3><div class="list" style="margin-top:10px">${fams || '<p class="sub">No families yet.</p>'}</div></div>
    ${h.org ? eventsPanel() : ''}
    <div class="panel"><h3>Room parents</h3><p class="sub">${esc(h.hosts.map((x) => (x.name || x.email) + (x.isMe ? ' (you)' : '')).join(', '))}</p>${me ? `<button class="btn sm ghost" data-act="stepDown" data-id="${me._id}">Step down as room parent</button>` : ''}</div>
    ${!S.me.name ? nameForm() : ''}`;
}

function render() {
  const signed = !!S.me;
  $('signin').classList.toggle('hide', signed);
  $('who').classList.toggle('hide', !signed);
  // Whosout admins owe a second step (assets/two-factor.js). Nothing else shows until it's done.
  const step2 = !!S.me?.secondFactor;
  woTwoFactor.gate(S.me, { q, m, done: load });
  const needsTerms = signed && !S.me.termsAccepted;
  $('terms').classList.toggle('hide', !needsTerms);
  const vs = signed ? views() : [];
  const nothing = signed && !step2 && !needsTerms && !vs.length && !session.getItem('whosout-school-invite');
  $('none').classList.toggle('hide', !nothing);
  $('app').classList.toggle('hide', !signed || nothing || needsTerms || step2);
  if (step2) { $('whoami').textContent = S.me.email; $('pick').classList.add('hide'); return; }
  if (!signed) {
    const inv = session.getItem('whosout-school-invite');
    const i = S.invite;
    const worth = i && (i.freeMonths || i.freeUntil) ? ` The normal price is ${i.size === 'large' ? '$750' : i.size === 'small' ? '$299' : '$299 or $750, by school size,'} a school year.` : '';
    const what = i && (i.role === 'host' ? `You’re invited to be a room parent for ${i.className || 'a class'} at ${i.school}.` : `You’re invited to run ${i.org} on Whosout.${i.freeUntil ? ` It’s free until ${freeDay(i.freeUntil)}, no card needed.` : i.freeMonths ? ` It’s free for ${plural(i.freeMonths, 'month', 'months')}, no card needed.` : ''}`);
    const late = i && i.expiresAt < Date.now();
    $('signinSub').textContent = late ? 'This invite link has expired. Ask for a new one.' : what ? `${what}${worth} Sign in with ${i.email}.` : inv ? 'You’ve been invited. Sign in with the email address the invite was sent to.' : 'For PTO and PTA teams, school staff and room parents. We email you a 6-digit code. No password to remember.';
    $('signup').classList.toggle('hide', !!inv);
    $('picked').classList.toggle('hide', !pickedSize());
    const offer = window.whosoutPtaOffer;
    $('offer').classList.toggle('hide', !offer);
    if (offer) $('offer').innerHTML = `<b>Free signups through winter break.</b> Sign up by January 15 and you pay $0 through ${offer.day}, instead of ${{ small: '<s>$299</s>', large: '<s>$750</s>' }[pickedSize()] || '<s>$299</s> or <s>$750</s>, by school size,'} a school year. No card, and nothing renews.`;
    if (pickedSize()) $('picked').innerHTML = offer ? `You picked <b>${SIZE[pickedSize()]}</b>. If you keep going after ${offer.day}, that’s the normal price, and you can change the size then.` : `You picked <b>${SIZE[pickedSize()]}</b>. You pay after we’ve verified you, by card or invoice, and can change the size then.`;
    if (S.flash) { $('smsg').innerHTML = S.flash; S.flash = ''; }
    return;
  }
  $('whoami').textContent = S.me.email;
  $('pick').classList.add('hide');
  const promised = S.me.orgs.find((o) => o.offerThrough && o.role === 'owner');
  if (needsTerms && S.invite && (S.invite.freeMonths || S.invite.freeUntil)) $('termsPrice').textContent = `Whosout is free for ${S.invite.org} ${S.invite.freeUntil ? `until ${freeDay(S.invite.freeUntil)}` : `for ${plural(S.invite.freeMonths, 'month', 'months')}, starting today`}. No card, and nothing renews. After that a school year is $299 for schools under 300 families, or $750 for 300 or more, only if you choose to keep going.`;
  else if (needsTerms && promised) $('termsPrice').textContent = `Whosout is free for ${promised.name} through ${ymdLong(promised.offerThrough)} once we’ve verified you. No card, and nothing renews. After that a school year is $299 for schools under 300 families, or $750 for 300 or more, only if you choose to keep going.`;
  if (needsTerms || nothing) return;
  $('pick').innerHTML = vs.map((v, i) => `<option value="${i}" ${same(v, S.view) ? 'selected' : ''}>${esc(v.label)}</option>`).join('');
  $('pick').classList.toggle('hide', vs.length < 2);
  const v = S.view;
  let tabs = [], body = '';
  if (v?.t === 'org') {
    tabs = TABS_ORG.filter((t) => t[0] !== 'plan' || S.bill || !S.d);
    if (!tabs.some((t) => t[0] === S.tab)) S.tab = 'overview';
    if (S.d) {
      const pend = S.d.org.pendingApproval && S.tab !== 'classes' ? `<div class="panel pend"><h3>Waiting for verification</h3><p class="sub" style="margin-bottom:0">${S.d.me.role === 'whosout' ? 'Signed up on whosout.co/schools. Check it’s really them, then verify it on the Schools tab of the super admin panel.' : `Thanks for signing up! We’ll check ${esc(S.d.org.name)} is really you, usually with a quick call. Set up classes and invite room parents meanwhile; class codes start working once you’re verified.${S.d.org.offerThrough ? ` Then it’s free through ${ymdLong(S.d.org.offerThrough)}.` : ''}`}</p></div>` : '';
      const paused = S.d.org.paused ? '<div class="panel pend"><h3>Paused</h3><p class="sub" style="margin-bottom:0">Whosout paused this account. Class codes don’t take new families; families already in stay. Email support@whosout.co.</p></div>' : '';
      // Whosout looking at one school: say so, since the page is what its team sees.
      const viewing = S.d.me.role === 'whosout' ? `<div class="note" style="margin:0 0 16px;background:light-dark(#EEEFFB,#25253a)"><span class="tag a" style="margin:0 6px 0 0">Super admin</span>You’re viewing ${esc(S.d.org.name)} as Whosout. Changes you make here are live. <a href="${PANEL}">Back to all schools</a></div>` : '';
      body = viewing + pend + paused + (S.tab !== 'plan' && (S.tab === 'overview' || S.d.org.freeEnded || S.d.org.paidEnded) ? (planState(S.d.org) === 'paid' || planState(S.d.org) === 'upcoming' ? '' : freeNote(S.d.org)) + (S.d.org.freeUntil || S.d.org.freeEnded ? '' : planNote(S.d.org)) : S.tab === 'plan' && planState(S.d.org) === 'free' ? giftPanel(S.d.org) : '') + (S.tab === 'overview' && !S.me.name && S.d.me.role !== 'whosout' ? nameForm() : '') + V[S.tab]();
    }
  } else if (v?.t === 'host') {
    tabs = [['host', 'My class']];
    S.tab = 'host';
    if (S.host) body = hostPage();
  } else if (v?.t === 'admin') {
    tabs = [['admin', 'All schools']]; // main.am marks each panel "Super admin only", like the business portal
    S.tab = 'admin';
    if (S.admin) body = woSchools.page(S.admin);
  }
  const waiting = v?.t === 'org' && S.d ? S.d.totals.pending : v?.t === 'host' && S.host ? S.host.requests.length : 0;
  $('tabs').innerHTML = tabs.map(([k, l]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${l}${(k === 'classes' || k === 'host') && waiting ? `<span class="badge">${waiting}</span>` : ''}</button>`).join('');
  $('main').classList.toggle('am', v?.t === 'admin');
  $('main').innerHTML = S.flash + (body || '<div class="panel"><p class="sub">Loading…</p></div>');
  S.flash = '';
}

function flash(text, ok) {
  S.flash = `<div class="note ${ok ? 'ok' : 'err'}" role="status">${esc(text)}</div>`;
  if (S.me) render();
  else { $('smsg').innerHTML = S.flash; S.flash = ''; }
}

/** The school, and the class when it's a room parent's page. */
const where = () => (S.view.t === 'host' ? { orgId: S.host.org._id, circleId: S.view.id } : { orgId: S.d.org._id });

async function act(fn, okText) {
  try {
    await fn();
    await refresh();
    if (okText) flash(okText, true);
  } catch (e) { flash(e.message); }
}

// "The Wunderlichs" reads as "the Wunderlichs" inside a sentence.
const the = (n) => n.replace(/^The /, 'the ');

const NEW_CODE = { title: 'Make a new class code?', body: 'The old one stops working right away, flyers too. Families already in stay.', ok: 'Make new code', cancel: 'Keep this code', tone: 'primary' };

/** Whosout's buttons and form on the all-schools page (assets/school-admin.js). */
const schools = woSchools.wire({ m, act, flash, refresh, changed: async () => { S.me = await q('me'); }, open: (id) => { S.view = { t: 'org', id }; S.tab = S.editEv = S.editLink = S.impFail = null; S.d = S.bill = null; render(); refresh().catch((x) => flash(x.message)); } });

// ---------- Events ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; render(); return; }
  if (b.id === 'out') { call('mutation', 'partnerPortal:signOut', { token: S.token }).catch(() => {}); signedOut(); return; }
  if (b.id === 'again') { $('f2').classList.add('hide'); $('f1').classList.remove('hide'); $('em').focus(); return; }
  if (schools.click(b)) return;
  const id = b.dataset.id;
  const cls = () => S.d.classes.find((c) => c._id === id);
  const A = {
    rmHost: async () => (await woConfirm({ title: 'Remove this room parent?', body: 'They can’t let families in anymore.', ok: 'Remove', cancel: 'Keep them' })) && act(() => m('removeHost', { hostId: id })),
    resend: () => act(() => m('resendInvite', { inviteId: id }), 'Sent a new link. The old one no longer works.'),
    cancelInv: () => act(() => m('cancelInvite', { inviteId: id })),
    rename: async () => { const n = await woAsk({ title: 'Rename this class', body: 'Every family in it sees the new name.', value: cls().name, ok: 'Rename' }); if (n && n.trim()) act(() => m('renameClass', { circleId: id, name: n })); },
    newCode: async () => (await woConfirm(NEW_CODE)) && act(() => m('newClassCode', { circleId: id }), 'New code made.'),
    removeClass: async () => (await woConfirm({ title: `Remove ${cls().name}?`, body: 'Its circle goes away for every family in it. This can’t be undone.', ok: 'Remove class', cancel: 'Keep it' })) && act(() => m('removeClass', { circleId: id }), 'Removed.'),
    flyer: () => printFlyers([cls()], S.d.org.school),
    flyerAll: () => printFlyers(S.d.classes, S.d.org.school),
    rmMember: async () => (await woConfirm(b.dataset.self === '1' ? { title: 'Leave this team?', body: 'You’ll lose access right away.', ok: 'Leave', cancel: 'Stay' } : { title: 'Remove this person?', body: 'Their access ends right away.', ok: 'Remove', cancel: 'Keep them' })) && act(() => m('removeMember', { memberId: id })).then(() => b.dataset.self === '1' && load()),
    approve: () => act(() => m('approve', { requestId: id }), 'Let in. They’ll get a notification.'),
    decline: async () => (await woConfirm({ title: 'Decline this family?', body: 'They can ask again with the code.', ok: 'Decline', cancel: 'Not now' })) && act(() => m('decline', { requestId: id }), 'Declined.'),
    rmFamily: async () => (await woConfirm({ title: `Take ${the(b.dataset.name)} out of the class?`, body: 'They could ask again with the code, so make a new one if you need to.', ok: 'Take out', cancel: 'Keep them' })) && act(() => m('removeFamily', { circleId: S.host.circle._id, familyId: id }), 'Removed.'),
    hostFlyer: () => printFlyers([{ name: S.host.circle.name, code: S.host.circle.code }], S.host.org ? S.host.org.school : ''),
    hostNewCode: async () => (await woConfirm(NEW_CODE)) && act(() => m('newClassCode', { circleId: S.host.circle._id }), 'New code made.'),
    stepDown: async () => (await woConfirm({ title: 'Step down as room parent?', body: 'You won’t see this class here anymore.', ok: 'Step down', cancel: 'Stay on' })) && act(async () => { await m('removeHost', { hostId: id }); S.view = null; await load(); }),
    editEvent: () => { S.editEv = id; render(); $('fe').scrollIntoView({ block: 'start' }); $('et').focus(); },
    cancelEdit: () => { S.editEv = null; render(); },
    rmEvent: async () => (await woConfirm({ title: 'Delete this event?', body: 'Families won’t see it anymore.', ok: 'Delete', cancel: 'Keep it' })) && act(() => m('schoolEvents:remove', { eventId: id }), 'Deleted.'),
    pubEvent: () => act(() => m('schoolEventLinks:publish', { ...where(), eventId: id }), 'Published. Families it’s for see it in the app now.'),
    pubDrafts: async () => (await woConfirm({ title: `Publish all ${b.dataset.n} drafts?`, body: 'Each one shows in the app right away, only to the families it’s for.', ok: 'Publish', cancel: 'Not yet', tone: 'primary' })) && act(async () => { const n = await m('schoolEventLinks:publish', where()); flash(`Published ${plural(n, 'event', 'events')}.`, true); }),
    checkLink: async () => { b.disabled = true; b.textContent = 'Checking…'; try { const r = await ac('schoolEventLinks:checkNow', { linkId: id }); await refresh(); flash(checkedText(r), true); } catch (x) { await refresh().catch(() => {}); flash(x.message); } },
    editLink: () => { S.editLink = id; render(); },
    cancelLink: () => { S.editLink = null; render(); },
    rmLink: async () => (await woConfirm({ title: 'Stop importing from this link?', body: 'Its drafts are deleted. Published events stay.', ok: 'Stop importing', cancel: 'Keep it' })) && act(() => m('schoolEventLinks:removeLink', { linkId: id }), 'Removed.'),
    impClear: () => { S.impFail = null; render(); },
    stayOpen: () => act(() => m('closeClasses', { orgId: S.d.org._id, circleIds: [id], on: null }), 'It stays open.'),
    invoice: () => act(() => m('schoolBilling:requestInvoice', { orgId: S.d.org._id, size: $('p_size').value, startOn: $('p_start').value, note: $('p_note').value }), 'Asked. We’ll email you the invoice, usually within a day or two.'),
  };
  if (A[b.dataset.act]) A[b.dataset.act]();
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if ('who' in t.dataset) { $(`${t.id}c`).classList.toggle('hide', !t.value); return; }
  if (t.id === 'pick') { S.view = views()[Number(t.value)]; S.tab = S.editEv = S.editLink = S.impFail = null; S.d = S.host = S.bill = null; render(); refresh().catch((x) => flash(x.message)); return; }
  if (schools.change(t)) return;
  if (t.dataset.act === 'role') act(() => m('setRole', { memberId: t.dataset.id, role: t.value }));
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('button:not([type=button])');
  if (f.id === 'f1') {
    S.email = $('em').value.trim();
    btn.disabled = true;
    try {
      await call('mutation', 'sendCode', { email: S.email });
      f.classList.add('hide'); $('f2').classList.remove('hide');
      $('sentTo').textContent = `If ${S.email} has access, a code is on its way. It works for 15 minutes.`;
      $('smsg').innerHTML = '';
      $('code').focus();
    } catch (x) { flash(x.message); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'fs') {
    btn.disabled = true;
    try {
      S.email = $('s_email').value.trim();
      await call('mutation', 'signUp', { org: $('s_org').value, kind: $('s_kind').value, school: $('s_school').value, city: $('s_city').value, website: $('s_web').value, name: $('s_name').value, role: $('s_role').value, email: S.email, phone: $('s_phone').value, company: $('s_company').value });
      $('f1').classList.add('hide'); $('f2').classList.remove('hide'); $('signup').classList.add('hide');
      $('sentTo').textContent = `We emailed a code to ${S.email}. It works for 15 minutes.`;
      $('signin').scrollIntoView({ block: 'start' });
      $('code').focus();
    } catch (x) { flash(x.message); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'f2') {
    btn.disabled = true;
    try {
      const r = await call('mutation', 'signIn', { email: S.email, code: $('code').value });
      if (!r.ok) { flash(r.error); return; }
      S.token = r.token; store.setItem(KEY, r.token);
      $('code').value = ''; $('smsg').innerHTML = '';
      await load();
    } catch (x) { flash(x.message); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'ft') {
    btn.disabled = true;
    try { await m('acceptTerms', { version: S.me.termsVersion }); await load(); }
    catch (x) { flash(x.message); render(); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'fz') {
    const on = $('zd').value, list = yearClasses(S.d), left = list.filter((c) => !c.closesAt), pick = left.length ? left : list;
    if (await woConfirm({ title: `Close ${plural(pick.length, 'class', 'classes')} after ${ymdLong(on)}?`, body: 'Families stay together until then and get a heads-up two weeks before. You can change this any time before that day.', ok: 'Set last day', cancel: 'Not now', tone: 'primary' })) act(() => m('closeClasses', { orgId: S.d.org._id, circleIds: pick.map((c) => c._id), on }), 'Saved.');
    return;
  }
  if (f.id === 'fp') {
    btn.disabled = true;
    try {
      const orgId = S.d.org._id;
      const r = await pay('startCheckout', { orgId, size: $('p_size').value, startOn: $('p_start').value });
      session.setItem('whosout-school-paying', orgId);
      if (r.url) { location.href = r.url; return; } // the sample has no page to go to
      await afterStripe('done');
    } catch (x) { btn.disabled = false; flash(x.message); }
    return;
  }
  if (f.id === 'fimp') {
    btn.disabled = true; btn.textContent = 'Reading…';
    try {
      const url = $('lu').value, autoPublish = $('lap').checked, circleIds = readWho('iw');
      const r = await ac('schoolEventLinks:addLink', { orgId: where().orgId, circleIds, url, autoPublish, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      S.impFail = r.ok ? null : { url, autoPublish, circleIds, message: r.message };
      await refresh();
      if (r.ok) flash(!r.added ? 'Saved. There’s nothing new on that page right now. We’ll check every morning.' : `Imported ${plural(r.added, 'event', 'events')}${autoPublish ? '. The families you chose see them in the app now.' : ' as drafts. Look them over below, then publish.'}`, true);
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Import events';
      if ($('fimpErr')) $('fimpErr').innerHTML = `<div class="note err">${esc(x.message)}</div>`; else flash(x.message);
    }
    return;
  }
  if (f.id === 'fl') {
    try {
      const linkId = S.editLink;
      await m('schoolEventLinks:setLink', { linkId, autoPublish: $('lap2').checked, ...(S.view.t === 'host' ? {} : { circleIds: readWho('lw') }) });
      S.editLink = null;
      await refresh();
      flash('Saved.', true);
    } catch (x) { if ($('flErr')) $('flErr').innerHTML = `<div class="note err">${esc(x.message)}</div>`; else flash(x.message); }
    return;
  }
  if (f.id === 'fir') {
    const url = S.impFail.url, note = $('irn').value;
    act(async () => { await m('schoolEventLinks:requestIntegration', { ...where(), url, note }); S.impFail = null; }, 'Thanks. We’ll look at it and email you.');
    return;
  }
  if (f.id === 'fe') {
    btn.disabled = true;
    try {
      const ed = S.events.find((x) => x._id === S.editEv);
      // Day and times left as they were: keep them exactly, so an all-day or week-long event isn't cut short.
      const sameTime = ed && $('ed').value === localYmd(ed.startsAt) && $('es').value === localHm(ed.startsAt) && $('ee').value === localHm(ed.endsAt);
      const at = (time) => new Date(`${$('ed').value}T${time}`).getTime();
      const startsAt = sameTime ? ed.startsAt : at($('es').value);
      const fields = { title: $('et').value, note: $('en').value, link: $('el').value, startsAt, endsAt: sameTime ? ed.endsAt : at($('ee').value), details: woEvent.read() };
      const editing = S.editEv, host = S.view.t === 'host';
      const circleIds = readWho('ew');
      if (editing) await m('schoolEvents:update', { eventId: editing, ...(host ? {} : { circleIds }), ...fields });
      else await m('schoolEvents:add', { orgId: host ? S.host.org._id : S.d.org._id, circleIds, ...fields });
      S.editEv = null;
      await refresh();
      flash(ed?.draft ? 'Saved. It’s still a draft.' : editing ? 'Saved. It’s changed in the app now.' : 'Added. Families see it in the app’s Events tab now.', true);
    } catch (x) {
      // Keep what was typed: say what's wrong under the form.
      btn.disabled = false;
      if ($('feErr')) $('feErr').innerHTML = `<div class="note err">${esc(x.message)}</div>`; else flash(x.message);
    }
    return;
  }
  if (f.id === 'fc') {
    const names = $('cn').value.split('\n').map((x) => x.trim()).filter(Boolean);
    act(() => m('addClasses', { orgId: S.d.org._id, names, kind: $('ck').value }), `Added ${plural(names.length, 'class', 'classes')}. Invite a room parent for each.`);
    return;
  }
  if (f.dataset.form === 'host') {
    const email = f.querySelector('input').value;
    act(() => m('inviteHost', { circleId: f.dataset.id, email }), 'Invite sent. It works once and expires in 7 days.');
    return;
  }
  if (f.id === 'fi') { act(() => m('inviteMember', { orgId: S.d.org._id, email: $('ie').value, role: $('ir').value }), 'Invite sent. It works once and expires in 7 days.'); return; }
  if (f.id === 'fo') { act(() => m('updateOrg', { orgId: S.d.org._id, name: $('on').value, school: $('osch').value, city: $('oc').value, website: $('ow').value }), 'Saved.'); return; }
  if (schools.submit(f)) return;
  if (f.id === 'fy') { act(async () => { await m('setMyName', { name: $('yn').value }); S.me = await q('me'); }); return; }
});

// An invite link: keep the token for after sign-in, and take it out of the address bar.
const params = new URLSearchParams(location.search);
if (params.get('invite')) {
  session.setItem('whosout-school-invite', params.get('invite'));
  history.replaceState(null, '', location.pathname);
}
if (SIZE[params.get('size')]) store.setItem(SIZE_KEY, params.get('size'));
/** Back from Stripe: open that school's Plan tab and pull in the payment. */
async function afterStripe(state) {
  const orgId = session.getItem('whosout-school-paying');
  session.removeItem('whosout-school-paying');
  const v = S.me && views().find((x) => x.t === 'org' && x.id === orgId);
  if (!v) return;
  Object.assign(S, { view: v, tab: 'plan' });
  if (state === 'done') await pay('refresh', { orgId }).catch(() => {});
  await refresh().catch((x) => flash(x.message));
  if (state !== 'done') return flash('No payment was made. You can pay whenever you’re ready.');
  const last = S.bill?.payments[0];
  flash(last?.status === 'paid' ? 'Thank you! Your school year is paid. We emailed you the details.' : 'Thank you! We’ll email you as soon as your payment clears.', true);
}
const back = params.get('plan');
if (back) history.replaceState(null, '', location.pathname);
if (location.hash === '#signup') setTimeout(() => $('signup').scrollIntoView({ block: 'start' }), 0);
if (DEMO) DEMO.portal = { S, load, session };
load().then(() => { if (back) return afterStripe(back); });
})();
