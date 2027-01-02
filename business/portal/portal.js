/* Whosout for businesses (the business portal; "partner" is only the code's name). Talks to the app's Convex backend (convex/partnerPortal.ts)
   over Convex's HTTP API. The sign-in token lives in this browser's localStorage. */
(() => {
'use strict';
const CONVEX = window.WHOSOUT_CONVEX_URL || 'https://expert-donkey-696.convex.cloud';
const LOGOS = { 'stomping-grounds': '../logos/stomping-grounds.png' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FN = { logo: 'logo', header: 'header image', colors: 'brand colours', name: 'name' };
const KEY = 'whosout-partner-token';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n) => String(n).padStart(2, '0');
// Event and opening times belong to the place, not to whoever has the portal open: they're read
// and shown in the place's time zone (S.d.timezone, set under Listing), wherever the browser is.
const TZ_DEFAULT = 'America/Chicago';
const TZS = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii']];
const placeTz = () => (S.d && S.d.timezone) || TZ_DEFAULT;
const tzName = (tz = placeTz()) => (TZS.find(([z]) => z === tz) || [tz, tz])[1];
const fmtCache = {};
/** A moment's wall-clock parts in the place's time zone. */
function zp(ms, tz = placeTz()) {
  const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' }));
  const o = {};
  for (const x of f.formatToParts(ms)) o[x.type] = x.value;
  return { y: +o.year, mo: +o.month, d: +o.day, H: +o.hour % 24, M: +o.minute, S: +o.second, dow: DAYS.indexOf(o.weekday) };
}
/** "YYYY-MM-DD" + "HH:MM" on the place's clock, as a timestamp (right across daylight saving). */
function placeMs(date, time, tz = placeTz()) {
  const [y, mo, d] = date.split('-').map(Number), [H, M] = time.split(':').map(Number);
  const want = Date.UTC(y, mo - 1, d, H, M);
  const off = (ms) => { const p = zp(ms, tz); return Date.UTC(p.y, p.mo - 1, p.d, p.H, p.M, p.S) - ms; };
  let ms = want - off(want);
  ms = want - off(ms);
  return ms;
}
const toMs = (d) => (typeof d === 'number' ? d : d.getTime());
const ymd = (d) => { const p = zp(toMs(d)); return `${p.y}-${pad(p.mo)}-${pad(p.d)}`; };
const hm = (d) => { const p = zp(toMs(d)); return `${pad(p.H)}:${pad(p.M)}`; };
/** The place's calendar day after "YYYY-MM-DD". */
const nextDay = (key) => { const [y, mo, d] = key.split('-').map(Number); const n = new Date(Date.UTC(y, mo - 1, d + 1)); return `${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}-${pad(n.getUTCDate())}`; };
const t12 = (h) => { const [H, M] = h.split(':').map(Number); return `${H % 12 || 12}${M ? ':' + pad(M) : ''} ${H < 12 ? 'AM' : 'PM'}`; };
const when = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayLabel = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: placeTz() });

const CATS = [['playground', 'Play space / playground'], ['park', 'Park'], ['museum', 'Museum'], ['zoo', 'Zoo'], ['aquarium', 'Aquarium'], ['library', 'Library'], ['pool', 'Pool / splash pad'], ['garden', 'Garden'], ['restaurant', 'Restaurant'], ['event', 'Event venue']];
const catSelect = (id) => `<select id="${id}">${CATS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
const cityOf = (addr) => { const parts = String(addr || '').split(',').map((x) => x.trim()).filter(Boolean); const city = parts.length >= 3 ? parts.slice(-2).join(', ') : parts.length === 2 ? parts[1] : 'Memphis, TN'; return city.replace(/\s+\d{5}(-\d{4})?$/, ''); };
const ADD_COLORS = { sky: '#BFE3F2', ground: '#2F6E55', sun: '#FFC640' };
const S = { add: { claim: null, picked: new Set(), results: [] }, token: localStorage.getItem(KEY) || '', me: null, pid: null, tab: null, d: null, admin: null, schools: null, email: '', view: 'feed', evPage: 0, editEv: null, bill: null, stats: { key: '', data: null, days: 30, metric: 'pings' }, app: { key: '', data: null, days: 30, metric: 'users' }, log: { key: '', cursors: [null], i: 0, rows: null, next: null, done: true }, fam: { search: '', data: null } };

// The small "opens elsewhere" arrow.
const OUT = '<svg class="lo" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11L11 3M5 3h6v6"/></svg>';
const ic = (n, z) => `<img src="/assets/icons/${n}.svg" alt="" width="${z}" height="${z}" style="flex:none;vertical-align:middle">`;

// ---------- Convex HTTP API ----------
async function call(kind, path, args) {
  const res = await fetch(`${CONVEX}/api/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: path.includes(':') ? path : `partnerPortal:${path}`, args, format: 'json' }),
  });
  const body = await res.json().catch(() => ({ status: 'error', errorMessage: `HTTP ${res.status}` }));
  if (body.status === 'success') return body.value;
  const msg = typeof body.errorData === 'string' ? body.errorData : 'Something went wrong. Please try again.';
  if (msg === 'SIGNED_OUT') { signedOut(); throw new Error('Please sign in again.'); }
  if (msg === 'NEEDS_TERMS') { if (S.me) S.me.termsAccepted = false; render(); throw new Error('Please agree to the listing terms first.'); }
  if (msg === 'NEEDS_2FA') { load(); throw new Error('Type the code from your authenticator app first.'); }
  if (body.errorData === undefined) console.error(body.errorMessage);
  throw new Error(msg);
}
const q = (path, args = {}) => call('query', path, { token: S.token, ...args });
const m = (path, args = {}) => call('mutation', path, { token: S.token, ...args });
const ac = (path, args = {}) => call('action', path, { token: S.token, ...args });

function signedOut() {
  localStorage.removeItem(KEY);
  Object.assign(S, { token: '', me: null, d: null, admin: null, schools: null, pid: null });
  render();
}

// ---------- Loading ----------
async function load() {
  if (!S.token) return render();
  try {
    S.me = await q('me');
    if (!S.me) return signedOut();
    if (S.me.secondFactor || !S.me.termsAccepted) return render();
    const invite = sessionStorage.getItem('whosout-invite');
    if (invite) {
      sessionStorage.removeItem('whosout-invite');
      try {
        const r = await m('acceptInvite', { invite });
        S.pid = r.partnerId;
        S.me = await q('me');
        flash(`Welcome to ${r.name}’s team.`, true);
      } catch (e) { flash(e.message); }
    }
    const ids = S.me.partners.map((p) => p._id);
    if (toSchools && S.me.isAdmin) S.tab = 'schools';
    else if (!ids.includes(S.pid)) S.pid = S.me.partners.find((p) => p.role !== 'admin')?._id ?? null;
    if (S.me.isAdmin && !S.pid && !S.tab) S.tab = 'queue';
    await refresh();
  } catch (e) { flash(e.message); render(); }
}

async function refresh() {
  const jobs = [];
  if (S.pid) jobs.push(q('dashboard', { partnerId: S.pid }).then((d) => {
    S.d = d;
    S.bill = null;
    if (d.me.role !== 'editor') return q('partnerBilling:billing', { partnerId: S.pid }).then((b) => (S.bill = b)).catch(() => {});
  }));
  else { S.d = null; S.bill = null; }
  if (S.me?.isAdmin) jobs.push(q('adminOverview').then((a) => (S.admin = a)), fetchFamilies(), fetchSchools());
  await Promise.all(jobs);
  // Came from a plan button on the sales page: open Billing once.
  if (sessionStorage.getItem('whosout-plan') && S.d && S.d.me.role !== 'editor') { sessionStorage.removeItem('whosout-plan'); S.tab = 'billing'; }
  render();
}

// ---------- The phone preview ----------
// Labels copied from the app (mobile/src/lib/hours.ts) so the preview reads the same.
const mins = (h) => { const [H, M] = h.split(':').map(Number); return H * 60 + M; };
function openLabel(h, now = Date.now()) {
  const p = zp(toMs(now)), t = p.H * 60 + p.M, o = mins(h.open), c = mins(h.close);
  const isOpen = c > o ? t >= o && t < c : t >= o || t < c;
  if (isOpen) return `Open till ${t12(h.close)}`;
  if (c > o && t < o) return `Opens ${t12(h.open)}`;
  return 'Closed now';
}
function hoursToday(p) {
  if (p.weekHours && p.weekHours.length === 7) { const h = p.weekHours[zp(Date.now()).dow]; return h ? openLabel(h) : 'Closed today'; }
  return p.hours ? openLabel(p.hours) : null;
}
function eventWhen(s, e) {
  const now = Date.now(), today = ymd(now), tom = nextDay(today);
  const clock = (ms) => t12(hm(ms));
  const same = (x, y) => ymd(x) === ymd(y);
  const day = (ms) => (ymd(ms) === today ? 'Today' : ymd(ms) === tom ? 'Tomorrow' : dayLabel(ms));
  if (s <= now && e > now) return `On now · till ${same(e, now) ? clock(e) : day(e)}`;
  return same(s, e) ? `${day(s)} · ${clock(s)} to ${clock(e)}` : `${day(s)}, ${clock(s)} to ${day(e)}, ${clock(e)}`;
}
const logoSrc = (p) => p.logoUrl || LOGOS[p.logoKey] || '/assets/hoo.svg';

// The phone preview mirrors the app: the Today feed card (components/ping-card.tsx)
// and the place details screen (app/ping/[id].tsx). The family and times are samples.
function card() {
  if (!S.d) { $('card').innerHTML = ''; $('vt').innerHTML = ''; return; }
  const p = S.d.partner, c = p.colors;
  const pills = [hoursToday(p), p.address, ...p.tags].filter(Boolean);
  const PC = ['#FFF1C9', '#F1DFCC', '#CFE3D8'];
  const pillHtml = pills.length ? `<div class="pills">${pills.map((x, i) => `<span style="background:${PC[i % 3]}">${esc(x)}</span>`).join('')}</div>` : '';
  const live = S.d.events.filter((e) => e.published && e.endsAt > Date.now()).sort((x, y) => x.startsAt - y.startsAt);
  const scene = p.headerUrl
    ? `<div class="scene" style="background:${esc(c.sky)} url('${esc(p.headerUrl)}') center/cover no-repeat">`
    : `<div class="scene" style="background:${esc(c.sky)}"><div class="sun" style="background:${esc(c.sun)}"></div><div class="gr" style="background:${esc(c.ground)}"></div>`;
  const until = `Here now · until ${t12(hm(new Date(Date.now() + 90 * 60000)))}`;
  const area = (S.d.places[0] && S.d.places[0].area) || '';
  // Like the app: 3 events at a time, up to 30, with Prev / Next.
  const evList = live.slice(0, 30), evPages = Math.ceil(evList.length / 3);
  const evAt = Math.max(0, Math.min(S.evPage, evPages - 1)); S.evPage = evAt;
  const evShown = evList.slice(evAt * 3, evAt * 3 + 3);
  // A community group has no place, so all families see are its events.
  const views = p.group ? ['events'] : ['feed', 'details', 'events'];
  if (!views.includes(S.view)) S.view = views[0];
  $('vt').innerHTML = views.map((v) => `<button data-view="${v}" class="${S.view === v ? 'on' : ''}">${{ feed: 'Feed card', details: 'Place details', events: 'Events tab' }[v]}</button>`).join('');
  if (S.view === 'events') {
    const soon = live.slice(0, 4);
    $('card').innerHTML = `<h4>${ic('calendar', 26)}Events</h4>${soon.map((e) => `<div class="pc" style="margin-bottom:10px"><div class="pb" style="padding-top:12px"><div class="tr"><img src="${esc(logoSrc(p))}" alt="${esc(p.name)} logo" style="margin-top:0"><div><strong>${esc(e.title)}</strong><small>${esc(eventWhen(e.startsAt, e.endsAt))}</small><small>${esc(p.name)}${woEvent.line(e) ? ' · ' + woEvent.line(e) : ''}</small></div></div></div></div>`).join('') || '<p class="shr">Nothing coming up. Add an event and it shows here.</p>'}<p class="shr">Mixed in with other events nearby, soonest first.</p>`;
  } else if (S.view === 'feed') {
    $('card').innerHTML = `<h4>${ic('campfire', 26)}Here now (1)</h4><div class="pc">${scene}<span class="rib">HERE NOW</span></div>
    <div class="pb"><div class="tr"><img src="${esc(logoSrc(p))}" alt="${esc(p.name)} logo"><div><span class="cl">${ic('check', 13)}CLAIMED PLACE</span><strong>${esc(p.name)}</strong><small>${until}</small></div></div>
    ${pillHtml}${live.length ? `<span class="cnt">${ic('calendar', 15)}${live.length} upcoming ${live.length === 1 ? 'event' : 'events'}</span>` : ''}
    <div class="fam"><i aria-hidden="true">P</i><span>The Parkers<small>with Mia &amp; Leo</small></span></div>
    <p class="shr">Shared with your circles. No replies needed.</p></div></div>`;
  } else {
    $('card').innerHTML = `<div class="back" aria-hidden="true">‹</div><div class="pc dv">${scene}</div>
    <div class="pb"><img class="big" src="${esc(logoSrc(p))}" alt="${esc(p.name)} logo"><span class="cl">${ic('check', 13)}CLAIMED PLACE</span><strong>${esc(p.name)}</strong>${area ? `<span class="area">${esc(area)}</span>` : ''}${pillHtml}
    ${live.length ? `<div class="evl"><b>${ic('calendar', 17)}EVENTS FROM ${esc(p.name.toUpperCase())}</b>${evShown.map((e) => { const inner = `<b>${esc(e.title)}${e.link ? '' + OUT + '' : ''}</b><small>${esc(eventWhen(e.startsAt, e.endsAt))}</small>${e.note ? esc(e.note) : ''}`; return e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer" title="Opens ${esc(e.link)}">${inner}</a>` : `<div>${inner}</div>`; }).join('')}${evPages > 1 ? `<div class="pg"><button type="button" data-ev="-1" ${evAt === 0 ? 'disabled' : ''} aria-label="Earlier events">‹ Prev</button><small>${evAt + 1} of ${evPages}</small><button type="button" data-ev="1" ${evAt === evPages - 1 ? 'disabled' : ''} aria-label="More events">Next ›</button></div>` : ''}</div>` : ''}
    <span class="hn">${until}</span><span class="none">No other families here or coming yet</span>
    </div></div>`;
  }
}

// ---------- Views ----------
const ROLE = { owner: 'Owner', editor: 'Editor', admin: 'Whosout' };
const isOwner = () => S.d && S.d.me.role !== 'editor';
const pendingFor = (f) => S.d.pending.find((x) => x.field === f);

/** Where an event is: its own place unless they say. Groups, and businesses with several places, should say. */
const whereField = () => {
  const names = [...new Set(S.d.places.map((x) => x.name))];
  if (S.d.partner.group) return { label: 'Where it is', example: 'Shelter 3, Shelby Farms' };
  return names.length > 1 ? { label: 'Which of your places', example: names[0], list: names } : { label: 'Where, if it’s not at your place (optional)', example: 'Overton Park Shell' };
};

const V = {
  listing() {
    const p = S.d.partner;
    const week = p.weekHours || DAYS.map(() => (p.hours ? { ...p.hours } : null));
    return `<div class="panel"><h2>Listing</h2><p class="sub">These go live as soon as you save. ${p.group ? 'Families near your city see your events in the app’s Events tab.' : 'Families see them on every Ping at your place.'} Logo, header image, colours and name are under Brand.</p>
    ${S.d.places.length || p.group ? '' : '<div class="note">No places are linked to this listing yet, so it isn’t showing in the app. Whosout links them for you.</div>'}
    <form id="fl">${p.group ? `<label for="gc">City</label><input id="gc" maxlength="60" required placeholder="Memphis, TN" value="${esc(p.city)}">` : ''}<label for="ad">${p.group ? 'Address (optional)' : 'Address'}</label><input id="ad" maxlength="80" value="${esc(p.address)}">
    <label for="tz">Time zone</label><select id="tz">${TZS.map(([z, n]) => `<option value="${z}" ${z === placeTz() ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <p class="sub" style="margin:4px 0 0">Your hours and event times are in this time zone, wherever you edit them from.</p>
    <label>Tags (up to 3, shown as pills)</label><div class="row">${[0, 1, 2].map((i) => `<input id="tg${i}" maxlength="18" value="${esc(p.tags[i] || '')}" aria-label="Tag ${i + 1}">`).join('')}</div>
    ${p.group ? '' : '<label>Hours</label>'}<div style="overflow-x:auto" class="${p.group ? 'hide' : ''}"><table class="hours"><tbody>${week.map((h, i) => `<tr><td style="width:3.5em"><b>${DAYS[i]}</b></td><td><input type="time" id="o${i}" value="${h ? h.open : '09:00'}" ${h ? '' : 'disabled'} aria-label="${DAYS[i]} open"></td><td><input type="time" id="x${i}" value="${h ? h.close : '17:00'}" ${h ? '' : 'disabled'} aria-label="${DAYS[i]} close"></td><td style="white-space:nowrap"><label style="display:flex;gap:6px;align-items:center;margin:0;font-weight:700"><input type="checkbox" id="cl${i}" ${h ? '' : 'checked'}>Closed</label></td></tr>`).join('')}</tbody></table></div>
    <div class="acts"><button class="btn">Save listing</button></div></form></div>
    ${S.d.me.role === 'admin' ? `<div class="panel adm"><h3>Linked places</h3><p class="sub">Only Whosout sees these controls. Pings at linked places get the Claimed card.</p><div class="list">${S.d.places.length ? S.d.places.map((x) => `<div class="item"><div>${esc(x.name)} <small style="color:var(--soft)">${esc(x.area)}</small></div><button class="btn sm ghost" data-act="unlinkPlace" data-id="${x._id}">Unlink</button></div>`).join('') : '<p class="sub">None yet.</p>'}</div>
    <form id="fbp"><label>Add a place families can pick</label><p class="sub" style="margin:0 0 6px">Creates a public place named ${esc(S.d.partner.name)} that everyone finds in search, already linked here.</p><div class="row"><div>${catSelect('bpc')}</div><div><input id="bpa" maxlength="60" aria-label="City" value="${esc(cityOf(S.d.partner.address))}"></div><button class="btn ghost" style="flex:none">Add place</button></div></form>
    <label for="ps">Link more saved places</label><div class="row"><input id="ps" placeholder="Search by name" value="${esc(S.d.partner.name)}"><button type="button" class="btn ghost" style="flex:none" data-act="searchPlaces" data-mode="link">Search</button></div><div id="pres" class="list" style="margin-top:8px"></div></div>`
    : S.d.places.length ? `<div class="panel"><h3>Linked places</h3><p class="sub">Pings at these saved places get your card.</p><ul style="margin:0;padding-left:1.2em">${S.d.places.map((x) => `<li>${esc(x.name)} <small style="color:var(--soft)">${esc(x.area)}</small></li>`).join('')}</ul></div>` : ''}`;
  },
  brand() {
    const p = S.d.partner;
    const img = (f, cur, hint, wide) => {
      const pd = pendingFor(f);
      const box = (v) => (v ? `<img src="${esc(v)}" alt="" style="${wide ? 'width:180px;height:60px;object-fit:cover' : ''}">` : '<span class="nobox">None</span>');
      return `<div class="cmp" style="margin-top:10px">${box(cur)}<div>${cur ? 'Current' : 'No ' + FN[f] + ' yet'}${f === 'header' && !cur ? ', so the card uses your brand colours' : ''}<br><small style="color:var(--soft)">${hint}</small></div></div>
      ${pd ? `<div class="note"><div class="cmp">${pd.fileUrl ? box(pd.fileUrl) : '<b>Remove it</b>'}<div><b>Waiting for approval</b><br>Sent by ${esc(pd.by)} · ${esc(when(pd._creationTime))}</div></div><div class="acts"><button class="btn sm ghost" data-act="cancelChange" data-id="${pd._id}">Cancel this change</button></div></div>`
      : `<div class="acts"><label class="btn ghost" style="display:inline-flex;align-items:center;margin:0">Upload ${FN[f]}<input type="file" id="up_${f}" accept="image/png,image/jpeg" class="hide"></label>${f === 'header' && cur ? '<button class="btn ghost" data-act="removeHeader">Remove header image</button>' : ''}</div>`}`;
    };
    const pc = pendingFor('colors'), pn = pendingFor('name');
    const sw = (c) => ['sky', 'ground', 'sun'].map((k) => `<span class="sw" style="background:${esc(c[k])}" title="${k}"></span>`).join('');
    return `<div class="panel"><h2>Brand</h2><p class="sub">Your logo, header image, brand colours and name are what families recognise on the card, so every change waits for Whosout to approve. Until then the card keeps the current one.</p>
    <h3>Logo</h3>${img('logo', p.logoUrl || LOGOS[p.logoKey], 'Square PNG or JPG, at least 512 px, under 4 MB')}
    <h3 style="margin-top:24px">Header image</h3>${img('header', p.headerUrl, 'Wide, 3:1, at least 1200 × 400. Your venue or your own artwork.', 1)}
    <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">What’s allowed</summary><ul style="margin:6px 0 0;padding-left:1.2em;font-size:14.5px"><li>Only your own photos or artwork of your place, or your brand graphics, with permission from anyone pictured.</li><li>No text, prices, offers, QR codes or other businesses’ logos.</li><li>No recognisable children’s faces.</li><li>No image? The card uses your brand colours instead.</li></ul></details>
    <h3 style="margin-top:24px">Brand colours</h3><p class="sub" style="margin-bottom:6px">From your brand guide. Shown only when there’s no header image.</p>
    <div class="cmp">${sw(p.colors)}</div>
    ${pc ? `<div class="note"><div class="cmp">${sw(pc.colors)}<div><b>Waiting for approval</b><br>Sent by ${esc(pc.by)} · ${esc(when(pc._creationTime))}</div></div><div class="acts"><button class="btn sm ghost" data-act="cancelChange" data-id="${pc._id}">Cancel this change</button></div></div>`
    : `<form id="fc"><div class="row" style="flex-wrap:nowrap;gap:16px;margin-top:8px">${['sky', 'ground', 'sun'].map((k) => `<div style="flex:none"><input type="color" id="c_${k}" value="${esc(p.colors[k])}" aria-label="${k}"><div style="font-size:13px">${k[0].toUpperCase() + k.slice(1)}</div></div>`).join('')}<button class="btn ghost" style="flex:none;align-self:center">Send for approval</button></div></form>`}
    <h3 style="margin-top:24px">Business name</h3>
    ${pn ? `<div class="note"><b>Waiting for approval:</b> “${esc(p.name)}” → “${esc(pn.name)}”<br><small>Sent by ${esc(pn.by)} · ${esc(when(pn._creationTime))}</small><div class="acts"><button class="btn sm ghost" data-act="cancelChange" data-id="${pn._id}">Cancel this change</button></div></div>`
    : `<form id="fn"><label for="nm">Name on the card</label><div class="row"><input id="nm" value="${esc(p.name)}" maxlength="40"><button class="btn" style="flex:none">Send for approval</button></div></form>`}</div>`;
  },
  events() {
    const ev = [...S.d.events].sort((a, b) => a.startsAt - b.startsAt);
    const today = ymd(new Date());
    const ed = S.editEv && ev.find((e) => e._id === S.editEv); // the event being edited, if any
    const drafts = ev.filter((e) => !e.published).length;
    return importPanel() + `<div class="panel"><h2>Events</h2><p class="sub">Published events go live right away. Families nearby see them in the app’s Events tab, sorted by time. ${S.d.partner.group ? '' : 'They’re also on your place’s page. '}Parents can save one, or tell their circles they’re going. You see totals, never who.</p>
    ${drafts > 1 ? `<div class="acts" style="margin:0 0 10px"><button class="btn sm" data-act="pubDrafts">Publish all ${drafts} drafts</button></div>` : ''}
    <div class="list">${ev.length ? ev.map((e) => `<div class="item"><div><b>${esc(e.title)}${e.published ? '<span class="tag g">Published</span>' : '<span class="tag">Draft</span>'}${ymd(new Date(e.startsAt)) === today ? '<span class="tag y">Today</span>' : ''}${e.imported ? `<span class="tag" title="${e.edited ? 'You edited it here, so daily checks leave it alone' : 'From your website. Daily checks keep it up to date'}">${e.edited ? 'Imported, edited' : 'Imported'}</span>` : ''}</b><small>${esc(dayLabel(e.startsAt))}, ${t12(hm(new Date(e.startsAt)))} to ${t12(hm(new Date(e.endsAt)))}${woEvent.line(e) ? ' · ' + woEvent.line(e) : ''}${e.note ? ' · ' + esc(e.note) : ''}</small>${e.link ? `<small style="display:block;min-width:0"><a class="ell" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer" title="${esc(e.link)}">${esc(e.link.replace(/^https:\/\//, ''))} ${OUT}</a></small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm ghost" data-act="editEvent" data-id="${e._id}">Edit</button><button class="btn sm ghost" data-act="togglePub" data-id="${e._id}" data-pub="${e.published ? 0 : 1}">${e.published ? 'Unpublish' : 'Publish'}</button><button class="btn sm ghost" data-act="delEvent" data-id="${e._id}">Delete</button></div></div>`).join('') : '<p class="sub">No upcoming events.</p>'}</div></div>
    <div class="panel" id="evForm"><h3>${ed ? `Edit “${esc(ed.title)}”` : 'Add an event'}</h3><form id="fe"><label for="et">Title</label><input id="et" required maxlength="50" placeholder="Pajama movie morning" value="${esc(ed ? ed.title : '')}"><div class="row"><div><label for="ed">Date</label><input type="date" id="ed" value="${ed ? ymd(ed.startsAt) : today}" min="${ed && ymd(ed.startsAt) < today ? ymd(ed.startsAt) : today}" required></div><div><label for="es">Starts</label><input type="time" id="es" value="${ed ? hm(ed.startsAt) : '10:00'}" required></div><div><label for="ee">Ends</label><input type="time" id="ee" value="${ed ? hm(ed.endsAt) : '11:00'}" required></div></div><p class="sub" style="margin:4px 0 0">Times are ${esc(tzName())} time. Change it under Listing.</p><label for="en">One line for families (optional)</label><input id="en" maxlength="80" value="${esc(ed && ed.note ? ed.note : '')}">${woEvent.fields(ed, whereField())}<label for="el">Link (optional)</label><input id="el" type="url" inputmode="url" maxlength="300" placeholder="https://yourplace.com/events/story-time" value="${esc(ed && ed.link ? ed.link : '')}"><p class="sub" style="margin:4px 0 0">Tickets, sign-up or details. In the app it’s the Event page button.</p><div class="acts">${ed ? `<button class="btn">Save changes</button><button type="button" class="btn ghost" data-act="cancelEdit">Cancel</button>` : '<button class="btn" name="pub" value="1">Publish</button><button class="btn ghost" name="pub" value="0">Save as draft</button>'}</div>${ed && ed.published ? '<p class="sub" style="margin:6px 0 0">This event is published, so changes show in the app as soon as you save.</p>' : ''}</form></div>`;
  },
  team() {
    if (!isOwner()) return `<div class="panel"><h2>Team</h2><div class="note">Only owners can see and manage the team. You’re an editor, so you can change the listing, brand requests and events.</div></div>`;
    const owners = S.d.team.filter((x) => x.role === 'owner').length;
    const mine = S.d.me.memberId;
    return `<div class="panel"><h2>Team</h2><p class="sub">Owners manage everything, including who has access. Editors manage the listing, brand requests and events. There’s always at least one owner.</p>
    ${S.d.team.length ? `<table><thead><tr><th>Person</th><th>Role</th><th></th></tr></thead><tbody>${S.d.team.map((x) => { const last = x.role === 'owner' && owners === 1; const self = x._id === mine; return `<tr><td><b>${esc(x.name || x.email)}${self ? ' (you)' : ''}</b><br><small style="color:var(--soft)">${esc(x.email)}</small></td><td><select data-act="role" data-id="${x._id}" aria-label="Role for ${esc(x.email)}" ${last ? 'disabled title="The last owner can’t change role"' : ''}><option value="owner" ${x.role === 'owner' ? 'selected' : ''}>Owner</option><option value="editor" ${x.role === 'editor' ? 'selected' : ''}>Editor</option></select></td><td style="text-align:right"><button class="btn sm ghost" data-act="remove" data-id="${x._id}" data-self="${self ? 1 : 0}" ${last ? 'disabled title="Make someone else owner first"' : ''}>${self ? 'Leave' : 'Remove'}</button></td></tr>`; }).join('')}</tbody></table>` : '<div class="note">No one is on this team yet. Whosout invites the first owner.</div>'}
    ${owners === 1 ? '<p class="sub" style="margin-top:10px">To hand over ownership: make someone else an owner, then leave or change your own role.</p>' : ''}</div>
    <div class="panel"><h3>Invite someone</h3><form id="fi"><div class="row"><div><label for="ie">Email</label><input type="email" id="ie" required placeholder="name@yourplace.com"></div><div style="flex:0 1 150px"><label for="ir">Role</label><select id="ir"><option value="editor">Editor</option><option value="owner">Owner</option></select></div><button class="btn" style="flex:none">Send invite</button></div></form>
    <h3 style="margin-top:20px">Waiting to accept</h3><div class="list" style="margin-top:8px">${S.d.invites.length ? S.d.invites.map((i) => `<div class="item"><div><b>${esc(i.email)}<span class="tag">${i.role === 'owner' ? 'Owner' : 'Editor'}</span>${i.takeover ? '<span class="tag y">From Whosout</span>' : ''}</b><small>Invited by ${esc(i.invitedBy)} · link works once, expires ${new Date(i.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small></div>${i.takeover && S.d.me.role !== 'admin' ? '' : `<div class="acts" style="margin:0"><button class="btn sm ghost" data-act="resend" data-id="${i._id}">Resend</button><button class="btn sm ghost" data-act="cancelInv" data-id="${i._id}">Cancel</button></div>`}</div>`).join('') : '<p class="sub">No open invites.</p>'}</div></div>`;
  },
  security: () => '<div class="panel" id="secPanel"><p class="sub">Loading…</p></div>',
  activity() {
    // 10 per page, fetched from the server, newest first. Opening the tab starts at page 1.
    const L = S.log, key = S.pid || 'all';
    if (L.key !== key) { Object.assign(L, { key, cursors: [null], i: 0, rows: null, next: null, done: true }); fetchLog(); }
    const rows = L.rows;
    const pager = rows && (L.i > 0 || !L.done) ? `<div class="acts" style="justify-content:space-between;align-items:center"><button class="btn sm ghost" data-act="logPrev" ${L.i === 0 ? 'disabled' : ''}>‹ Newer</button><span style="color:var(--soft);font-size:14px">Page ${L.i + 1}</span><button class="btn sm ghost" data-act="logNext" ${L.done ? 'disabled' : ''}>Older ›</button></div>` : '';
    return `<div class="panel"><h2>Activity</h2><p class="sub">${S.pid ? 'Every change to ' + esc(S.d.partner.name) + ', who made it and when.' : 'Every business’s changes.'}</p><ul class="log">${!rows ? '<li>Loading…</li>' : rows.length ? rows.map((l) => `<li><time>${esc(when(l.at))}${l.partner ? ' · ' + esc(l.partner) : ''}</time><b>${esc(l.actor)}</b>: ${esc(l.action)}</li>`).join('') : '<li>Nothing yet.</li>'}</ul>${pager}</div>`;
  },
  queue() {
    const sw = (c) => ['sky', 'ground', 'sun'].map((k) => `<span class="sw" style="background:${esc(c[k])}"></span>`).join('');
    const cur = (x) => x.field === 'name' ? `“${esc(x.partner.name)}”` : x.field === 'colors' ? sw(x.partner.colors) : x.field === 'logo' ? `<img src="${esc(logoSrc(x.partner))}" alt="">` : x.partner.headerUrl ? `<img src="${esc(x.partner.headerUrl)}" alt="" style="width:150px;height:50px;object-fit:cover">` : '<span class="nobox">None</span>';
    const nu = (x) => x.field === 'name' ? `“${esc(x.name)}”` : x.field === 'colors' ? sw(x.colors) : x.fileUrl ? `<img src="${esc(x.fileUrl)}" alt="" style="${x.field === 'header' ? 'width:150px;height:50px;object-fit:cover' : ''}">` : '<span class="nobox">None (brand colours)</span>';
    const qv = S.admin.queue;
    return `<div class="panel"><h2>Approvals</h2><p class="sub">Brand changes from businesses. Check images: their own photos or artwork only, no text, prices, offers, QR codes, other logos or recognisable children’s faces.</p><div class="list">${qv.length ? qv.map((x) => `<div class="item"><div><b>${esc(x.partner.name)}: new ${FN[x.field]}</b><small>From ${esc(x.by)} · ${esc(when(x._creationTime))}</small><div class="cmp" style="margin-top:8px">${cur(x)}<span>→</span>${nu(x)}</div>${x.fileUrl ? `<small><a href="${esc(x.fileUrl)}" target="_blank" rel="noopener">Open full size</a></small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm" data-act="approve" data-id="${x._id}">Approve</button><button class="btn sm warn" data-act="decline" data-id="${x._id}">Decline</button></div></div>`).join('') : '<div class="note ok">Nothing waiting.</div>'}</div></div>`;
  },
  claims() {
    const cs = S.admin.claims;
    const ir = S.admin.integrationRequests || [];
    const reqs = ir.length ? `<div class="panel"><h2>Integration requests</h2><p class="sub">Businesses whose events page we couldn’t read. Add rules for the site in the app’s event import (convex/lib/eventImport.ts), tell them, then mark it done.</p><div class="list">${ir.map((r) => `<div class="item"><div style="min-width:0"><b>${esc(r.partner || 'A business')}</b><small class="ell" style="display:block"><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(shortUrl(r.url))} ${OUT}</a></small><small style="display:block">${esc(r.by)} · ${esc(when(r.at))}</small>${r.note ? `<small style="display:block">“${esc(r.note)}”</small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm" data-act="closeReq" data-id="${r._id}">Done</button></div></div>`).join('')}</div></div>` : '';
    return reqs + `<div class="panel"><h2>Claim requests</h2><p class="sub">Older claim requests, and signups that haven’t entered their emailed code yet (they become a business the moment they do). Check each one is really them (a call, or mail from the business’s own domain) before you set it up. Nothing is created until you do.</p><div class="list">${cs.length ? cs.map((c) => `<div class="item"><div><b>${esc(c.business)}${c.signup ? '<span class="tag y">Signup, email not confirmed yet</span>' : ''}</b><small>${esc(c.address)}${c.website ? ' · ' + esc(c.website) : ''}</small><small>${esc(c.name)}, ${esc(c.role)} · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>${c.phone ? ' · ' + esc(c.phone) : ''} · ${esc(when(c.at))}</small>${c.note ? `<small>“${esc(c.note)}”</small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm" data-act="setupClaim" data-id="${c._id}">Set up this business</button><button class="btn sm warn" data-act="declineClaim" data-id="${c._id}">Decline</button></div></div>`).join('') : '<div class="note ok">No open requests.</div>'}</div></div>`;
  },
  partners() {
    const c = S.add.claim;
    const addPanel = `<div class="panel" id="addPanel"><h2>Add a business</h2><p class="sub">${c ? `From ${esc(c.name)}’s claim. ` : ''}Creates the listing, links its saved places so Pings there get the Claimed card, and emails the owner an invite.</p>
    <form id="fa"><div class="row"><div><label for="an">Business name</label><input id="an" required maxlength="40" value="${esc(c ? c.business.slice(0, 40) : '')}"></div><div><label for="aa">Address (shown on the card)</label><input id="aa" maxlength="80" value="${esc(c ? c.address.slice(0, 80) : '')}"></div></div>
    <label>Brand colours (used until they upload a header image)</label><div class="row" style="flex-wrap:nowrap;gap:16px">${['sky', 'ground', 'sun'].map((k) => `<div style="flex:none"><input type="color" id="ac_${k}" value="${ADD_COLORS[k]}" aria-label="${k}"><div style="font-size:13px">${k[0].toUpperCase() + k.slice(1)}</div></div>`).join('')}</div>
    <label for="ps">Saved places to link</label><div class="row"><input id="ps" placeholder="Search by name, e.g. ${esc(c ? c.business.split(' ')[0] : 'Splash')}" value="${esc(c ? c.business : '')}"><button type="button" class="btn ghost" style="flex:none" data-act="searchPlaces">Search</button></div>
    <div id="pres" class="list" style="margin-top:8px"></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" id="anp" checked style="width:auto">Also add it as a place families can pick when they post</label>
    <div class="row"><div><label for="anc">Kind of place</label>${catSelect('anc')}</div><div><label for="ana">City</label><input id="ana" maxlength="60" value="${esc(cityOf(c && c.address))}"></div></div>
    <p class="sub" style="margin:4px 0 0">Leave this on unless a place you linked above already covers it. Everyone can find it in search right away.</p>
    <label for="ao">Owner’s email (optional)</label><input id="ao" type="email" value="${esc(c ? c.email : '')}" placeholder="owner@theirplace.com">
    <div class="acts"><button class="btn">Add business${c ? ' and close the claim' : ''}</button>${c ? '<button type="button" class="btn ghost" data-act="clearClaim">Start blank</button>' : ''}</div></form></div>`;
    return addPanel + `<div class="panel"><h2>Businesses</h2><p class="sub">New signups need verifying before they can pay: check it’s really them, open the business from the menu to link its places, then Verify. The Claimed card shows only while a business pays, or once you Turn on free (no payment; it also verifies them). Otherwise, and while paused, its places show the standard Ping card. Open a business from the menu at the top to see it as its owner does.</p><table><thead><tr><th>Venue</th><th>Owners</th><th>Status</th><th></th></tr></thead><tbody>
    ${S.admin.partners.map((p) => `<tr><td><b>${esc(p.name)}</b><br><small style="color:var(--soft)">${p.people} people · ${p.liveEvents} live events</small></td><td>${p.owners.length ? p.owners.map(esc).join(', ') : '<span class="tag r">None</span>'}</td><td>${LISTING_TAG[p.listing] || ''}${p.billing ? `<br><small style="color:var(--soft)">Billing: ${esc(BILL_STATUS[p.billing] || p.billing)}${p.billingEnds ? `, cancels ${day(p.billingEnds)}` : ''}</small>` : ''}${p.domainMatch === false ? '<br><span class="tag r" style="margin:4px 0 0">Email not at their domain: verify by hand</span>' : ''}${p.offer ? (p.offer.freeUntil ? `<br><span class="tag g" style="margin:4px 0 0">Holiday offer: free until ${day(p.offer.freeUntil)}</span>` : p.offer.ended ? '<br><span class="tag" style="margin:4px 0 0">Holiday offer used</span>' : '<br><span class="tag y" style="margin:4px 0 0">Holiday offer: 6 months free start when you verify</span>') : ''}${p.nonprofit === 'approved' ? '<br><span class="tag g" style="margin:4px 0 0">Nonprofit rate</span>' : p.nonprofit === 'requested' ? '<br><span class="tag y" style="margin:4px 0 0">Asked for nonprofit rate</span>' : ''}</td><td style="text-align:right;line-height:2.6">${p.nonprofit === 'requested' ? `<button class="btn sm ghost" data-act="npo" data-id="${p._id}" data-on="1">Approve nonprofit</button> <button class="btn sm ghost" data-act="npo" data-id="${p._id}" data-on="0">Decline nonprofit</button> ` : p.nonprofit === 'approved' ? `<button class="btn sm ghost" data-act="npo" data-id="${p._id}" data-on="0">Remove nonprofit rate</button> ` : ''}${p.pendingApproval ? `<button class="btn sm" data-act="approveBiz" data-id="${p._id}" data-name="${esc(p.name)}">Verify business</button> ` : ''}<button class="btn sm ${p.listing === "unpaid" ? "" : "ghost"}" data-act="comp" data-id="${p._id}" data-on="${p.comped ? 0 : 1}" data-name="${esc(p.name)}" data-pending="${p.pendingApproval ? 1 : 0}">${p.comped ? 'End free listing' : 'Turn on free'}</button> <button class="btn sm ghost" data-act="pause" data-id="${p._id}" data-paused="${p.paused ? 0 : 1}">${p.paused ? 'Resume' : 'Pause'}</button></td></tr>`).join('')}</tbody></table></div>
    <div class="panel"><h3>Set or reassign the owner</h3><p class="sub">Sends an owner invite. If the place already has an owner, they become an editor once the new owner accepts.</p><form id="fr"><div class="row"><div style="flex:0 1 220px"><label for="rp">Business</label><select id="rp">${S.admin.partners.map((p) => `<option value="${p._id}">${esc(p.name)}</option>`).join('')}</select></div><div><label for="re">Owner’s email</label><input id="re" type="email" required placeholder="owner@theirplace.com"></div><button class="btn" style="flex:none">Send owner invite</button></div></form></div>`;
  },
};

// ---------- Billing ----------
const BILL_STATUS = { active: 'Active', trialing: 'Trial', past_due: 'Payment failed, retrying', unpaid: 'Unpaid', canceled: 'Cancelled', incomplete: 'Waiting for payment', incomplete_expired: 'Expired', paused: 'Paused' };
const LISTING_TAG = {
  pending: '<span class="tag y">Needs verifying</span>',
  paused: '<span class="tag">Paused</span>',
  free: '<span class="tag g">On free</span>',
  paid: '<span class="tag g">Paid</span>',
  unpaid: '<span class="tag r">Not paid: standard card</span>',
};
const INV_STATUS = { paid: ['Paid', 'g'], open: ['Due', 'y'], uncollectible: ['Unpaid', 'r'], void: ['Void', ''] };
const money = (cents, cur = 'usd') => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: cur.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 });
const per = (i) => (i === 'year' ? 'year' : i === 'month' ? 'month' : i || '');
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
V.billing = () => {
  const b = S.bill;
  if (!b) return '<div class="panel"><p class="sub">Loading…</p></div>';
  const a = b.account;
  let top;
  // Free listings are a Whosout admin tool (Businesses tab); the business just sees that it's on.
  const freeNote = b.free ? '<div class="note ok">Your listing is on. There’s nothing to pay right now.</div>' : '';
  // Holiday offer (whosout.co/holiday): free months with no card, and they don't renew.
  const offerNote = b.offerFreeUntil
    ? `<div class="note ok">Holiday offer: your Claimed card is free until ${day(b.offerFreeUntil)}. No card needed, and nothing renews. ${a && a.live ? `Your plan’s first payment is on ${day(b.offerFreeUntil)}.` : `To keep it after that, you can pick a plan below. You won’t be charged until ${day(b.offerFreeUntil)}.`}</div>`
    : b.offerPending ? '<div class="note ok">Holiday offer: your six free months start the day we verify your business. No card needed.</div>' : '';
  if (b.free && !(a && a.status && a.live)) {
    top = `<div class="panel"><h2>Billing</h2>${freeNote}</div>`;
  } else if (a && a.status) {
    const st = a.endsAt && a.status !== 'canceled' ? `Cancels ${day(a.endsAt)}` : BILL_STATUS[a.status] || a.status;
    const tone = a.endsAt && a.status !== 'canceled' ? 'y' : a.status === 'active' || a.status === 'trialing' ? 'g' : a.status === 'canceled' ? '' : 'r';
    top = `<div class="panel"><h2>Billing</h2><p class="sub">Payments are handled by Stripe. Whosout never sees your card number.</p>
    <div class="item"><div><b>${esc(a.planLabel || 'Your plan')}<span class="tag ${tone}">${esc(st)}</span></b>${a.amountCents != null ? `<small style="display:block">${money(a.amountCents, a.currency)} a ${per(a.interval)}</small>` : ''}${a.status === 'canceled' ? (a.currentPeriodEnd ? `<small style="display:block">Ended ${day(a.currentPeriodEnd)}</small>` : '') : a.endsAt ? `<small style="display:block">Ends ${day(a.endsAt)}</small>` : a.currentPeriodEnd ? `<small style="display:block">Renews ${day(a.currentPeriodEnd)}</small>` : ''}</div></div>
    ${a.endsAt && a.status !== 'canceled' ? `<div class="note">Your plan is cancelled and won’t renew. Your Claimed card stays on until ${day(a.endsAt)}, then your place shows the standard card. Changed your mind? Use Change or cancel plan to keep it.</div>` : ''}
    ${a.status === 'past_due' || a.status === 'unpaid' ? '<div class="note err">Your last payment didn’t go through. Update your card to keep your listing on.</div>' : ''}
    <h3 style="margin-top:18px">Payment method</h3><div class="paycard" style="margin-top:8px">${a.card ? `<span class="cc">${esc(a.card.brand.toUpperCase())} •••• ${esc(a.card.last4)}</span><small style="color:var(--soft)">Expires ${String(a.card.expMonth).padStart(2, '0')}/${String(a.card.expYear).slice(-2)}</small>` : '<small style="color:var(--soft)">No card on file.</small>'}</div>
    <div class="acts"><button class="btn" data-act="manageBilling">${a.card ? 'Update payment method' : 'Add a payment method'}</button><button class="btn ghost" data-act="manageBilling">Change or cancel plan</button></div></div>`;
    if (b.free) top = top.replace('</p>', '</p>' + freeNote);
    if (offerNote) top = top.replace('</p>', '</p>' + offerNote);
    if (a.status === 'canceled' && !b.free) top = top.replace('</p>', '</p><div class="note err">Your plan has ended, so your place shows the standard card. Pick a plan below to turn your Claimed card back on.</div>');
  } else {
    const mo = b.plans.find((x) => x.interval === 'month');
    const save = (p, k) => (mo && p.interval === 'year' ? Math.round((1 - p[k] / (mo[k] * 12)) * 100) : 0);
    const plans = b.plans.map((p) => `<div class="plan"><b>${esc(p.label)}${save(p, 'amountCents') > 0 ? `<span class="tag g">Save ${save(p, 'amountCents')}%</span>` : ''}</b><div class="amt">${money(p.amountCents)}<small> / ${per(p.interval)}</small></div>${p.regularCents > p.amountCents ? `<small style="color:var(--soft);font-weight:700">for your first ${p.interval === 'year' ? 'year' : `${p.introMonths} months`}, then ${money(p.regularCents)} a ${per(p.interval)}${save(p, 'regularCents') > 0 ? ` (save ${save(p, 'regularCents')}%)` : ''}</small>` : ''}<small style="color:var(--soft)">Logo and header on Pings at your place, hours, events with links, tags, analytics, and your team.</small><button class="btn" style="margin-top:auto" data-act="checkout" data-plan="${p.key}" ${p.available ? '' : 'disabled'}>Choose ${esc(p.label)}</button></div>`).join('');
    top = `<div class="panel"><h2>Billing</h2><p class="sub">Pick a plan to keep your Claimed card on families’ Pings. You pay securely on Stripe and can change or cancel any time.</p>
    ${offerNote}
    ${b.nonprofit === 'approved' ? '<div class="note ok">Nonprofit rate applied.</div>' : b.nonprofit === 'requested' ? '<div class="note">You asked for the nonprofit rate. We’ll check and email you, then the lower prices show here. You can wait for that before picking a plan.</div>' : ''}
    ${b.verified === false ? '<div class="note">You can pick a plan once we’ve verified your business. Nothing is charged before then, and we’ll email you when it’s done.</div>' : ''}
    ${b.enabled ? '' : '<div class="note">Online payment isn’t switched on yet. We’ll email you about billing, and you won’t be charged until we agree a price.</div>'}
    <div class="plans">${plans}</div>
    <p class="sub" style="margin-top:12px">Plans renew automatically at the price shown each month or year, plus any tax, until you cancel. You can cancel any time here under Billing or by emailing support@whosout.co, and your listing stays on until the end of the period you’ve paid for. By choosing a plan you agree to the <a href="../terms/" target="_blank" rel="noopener">listing terms</a>.</p></div>`;
  }
  const inv = b.invoices;
  const hist = `<div class="panel"><h3>Billing history</h3>${inv.length ? `<div style="overflow-x:auto"><table><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${inv.map((i) => { const [l, t] = INV_STATUS[i.status] || [i.status, '']; return `<tr><td>${day(i.createdAt)}</td><td>${esc(i.description)}${i.number ? `<br><small style="color:var(--soft)">${esc(i.number)}</small>` : ''}</td><td>${money(i.amountCents, i.currency)}</td><td><span class="tag ${t}" style="margin:0">${esc(l)}</span></td><td style="text-align:right">${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${i.status === 'open' ? 'Pay' : 'Receipt'}</a>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="sub" style="margin-bottom:0">No invoices yet.</p>'}</div>`;
  return top + hist;
};

// ---------- Analytics ----------
const METRICS = [['pings', 'Pings', 'Pings families posted at your place'], ['joins', 'Joins', '“On our way”, “Might come” or “We’re here too” on those Pings'], ['shares', 'Shares', 'Circles those Pings were shared with'], ['reach', 'Times shared with families', 'Every time one of those Pings was shared with another family, so a family counts again for each Ping'], ['clicks', 'Link taps', 'Taps on your event links']];
async function fetchStats() {
  const st = S.stats, key = `${S.pid || 'all'}:${st.days}`;
  if (st.key === key) return;
  st.key = key; st.data = null;
  try {
    const d = await q('analytics', { ...(S.pid ? { partnerId: S.pid } : {}), days: st.days });
    if (st.key === key) st.data = d;
  } catch (x) { flash(x.message); }
  if (S.tab === 'analytics') render();
}
// Different families can't be added up day by day, so this one is a total without a chart.
const DIFFERENT = 'Different families reached', DIFFERENT_SINCE = 'December 27, 2026';
function bars(daily, metric) {
  daily = daily.map((d) => ({ ...d, [metric]: d[metric] || 0 }));
  const max = Math.max(1, ...daily.map((d) => d[metric]));
  const w = 640, h = 140, gap = daily.length > 60 ? 1 : 2, bw = (w - gap * (daily.length - 1)) / daily.length;
  const fmt = (dd) => new Date(dd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `<svg viewBox="0 0 ${w} ${h + 22}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(metric)} per day">
  <line x1="0" y1="${h}" x2="${w}" y2="${h}" stroke="var(--line)" stroke-width="1"/>
  ${daily.map((d, i) => { const bh = d[metric] ? Math.max(3, (d[metric] / max) * (h - 16)) : 0; return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="#2F6E55"><title>${fmt(d.day)}: ${d[metric]}</title></rect>`; }).join('')}
  <text x="0" y="${h + 16}" font-size="12" fill="var(--soft)">${fmt(daily[0].day)}</text><text x="${w}" y="${h + 16}" font-size="12" fill="var(--soft)" text-anchor="end">${fmt(daily[daily.length - 1].day)}</text>
  <text x="0" y="12" font-size="12" fill="var(--soft)">${max} max</text></svg>`;
}
// ---------- Whole app (Whosout admins only; the server refuses everyone else) ----------
const APP_METRICS = [['visits', 'Site visits', 'Visits to whosout.co, once per browser tab however many pages it opens'], ['taps', 'App Store taps', 'Taps on Download on the App Store buttons and whosout.co/get links'], ['users', 'Accounts', 'Grown-up accounts'], ['families', 'Families', 'Families set up in the app'], ['circles', 'Circles created', 'Circles families made'], ['circleJoins', 'Circle joins', 'Families joining a circle (including their own)'], ['pings', 'Pings', 'Pings families posted'], ['grownUps', 'Grown-ups only Pings', 'Pings posted as grown-ups only (no kids)'], ['joins', 'Joins', '“On our way”, “Might come” or “We’re here too” on a Ping'], ['places', 'Places added', 'Places saved to Whosout'], ['signups', 'Waitlist signups', 'Beta and launch-news signups on whosout.co'], ['inviteShares', 'Invites shared', 'Times someone shared their Invite 10 code from the app'], ['inviteJoins', 'Friends joined by invite', 'New families that set up with an Invite 10 code']];
async function fetchApp() {
  const st = S.app, key = `app:${st.days}`;
  if (st.key === key) return;
  st.key = key; st.data = null;
  try {
    const d = await call('query', 'appStats:overview', { token: S.token, days: st.days });
    if (st.key === key) st.data = d;
  } catch (x) { flash(x.message); }
  if (S.tab === 'analytics') render();
}
function appView() {
  const st = S.app;
  fetchApp();
  const range = `<div class="seg" style="background:var(--line);display:inline-flex">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'Since launch']].map(([n, l]) => `<button data-act="appDays" data-n="${n}" class="${st.days === n ? 'on' : ''}" style="color:var(--ink)">${l}</button>`).join('')}</div>`;
  const d = st.data;
  const head = `<div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>Whole app</h2>${range}</div><p class="sub">All of Whosout${d ? `, since ${esc(new Date(d.since + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))}` : ''}. Counts only. Only Whosout staff can see this.</p>`;
  if (!d) return head + '<p class="sub">Loading…</p></div>';
  const tiles = `<div class="stats three">${APP_METRICS.map(([k, l, help]) => `<button class="stat ${st.metric === k ? 'on' : ''}" data-act="appMetric" data-k="${k}" title="${esc(help)}"><b>${(d.allTime[k] ?? 0).toLocaleString()}</b><span>${l}</span><small style="color:var(--soft);font-weight:700">+${(d.inRange[k] ?? 0).toLocaleString()} ${st.days ? `in ${d.days} days` : 'since launch'}</small></button>`).join('')}</div>`;
  const tilesNote = `<p class="sub" style="margin:10px 0 0"><b>Joins</b> are another family tapping “On our way”, “Might come” or “We’re here too” on a Ping, once per family per Ping. <b>Circle joins</b> are families joining a circle, including circles they made themselves.</p>`;
  const ml = APP_METRICS.find((x) => x[0] === st.metric);
  const pingNote = st.metric === 'visits' ? ` Counted from ${d.funnel?.visitsSince ? esc(new Date(d.funnel.visitsSince + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) : 'December 17, 2026'}.` : st.metric === 'taps' ? ' Counted from December 10, 2026.' : ['pings', 'grownUps', 'joins'].includes(st.metric) ? `${st.metric === 'grownUps' ? ' Counted from December 13, 2026, when the option arrived.' : ''} Pings and their joins are deleted a week after they end, so days before ${d.pingsLoggedSince ? esc(new Date(d.pingsLoggedSince + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) : 'today'} only show what was still stored.` : ' Deleted accounts, families and circles drop out of these counts.';
  const chart = `<h3 style="margin:18px 0 6px">New ${esc(ml[1].toLowerCase())} per day</h3><p class="sub" style="margin:0 0 8px">${esc(ml[2])}. Days are in UTC.${pingNote}</p>${bars(d.daily, st.metric)}${d.capped ? '<div class="note">Some tables are too big to count this way now, so totals are low. Time to switch to running counters.</div>' : ''}</div>`;
  const x = d.extra;
  const facts = [['Families active today', x.activeFamilies1], ['Families active in 7 days', x.activeFamilies7], ['Pings a day', x.pingsPerDay], ['Pings that were grown-ups only', `${x.grownUpsShare ?? 0}%`], ['Circles per family', x.circlesPerFamily], ['Families per circle', x.familiesPerCircle], ['App Store taps', x.appStoreTaps], ['Beta signups', x.betaSignups], ['Launch-news signups', x.launchSignups], ['Businesses verified', x.businesses], ['Businesses waiting', x.businessesWaiting]];
  const more = `<div class="panel"><h3>At a glance</h3><table><tbody>${facts.map(([l, v]) => `<tr><td>${esc(l)}</td><td style="text-align:right"><b>${typeof v === 'string' ? esc(v) : Number(v).toLocaleString()}</b></td></tr>`).join('')}</tbody></table><p class="sub" style="margin:8px 0 0">“Active” means the family posted a Ping that started in that time.</p></div>`;
  return head + tiles + tilesNote + chart + funnelView(d.funnel, d.days, st.days) + citiesView(d.cities, d.days, st.days) + topPlacesView(d.topPlaces) + inviteGameView(d.inviteGame, d.days, st.days) + ballDropView(d.ballDrop) + more + onboardingView(d.onboarding);
}
/** From a visit to whosout.co to a family's first Ping, for the date range above. */
function funnelView(f, days, picked) {
  if (!f) return '';
  const pct = (n, of) => (of ? Math.min(100, Math.round((n / of) * 100)) : 0);
  const top = Math.max(1, f.visits, f.taps, f.accounts);
  const row = (label, n, prev, help) => `<tr><td>${esc(label)}${help ? `<br><small style="color:var(--soft);font-weight:700">${esc(help)}</small>` : ''}</td><td style="width:38%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${pct(n, top)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td><td style="text-align:right;white-space:nowrap"><b>${Number(n).toLocaleString()}</b>${prev === undefined ? '' : ` <small style="color:var(--soft)">${prev ? `${pct(n, prev)}%` : '–'}</small>`}</td></tr>`;
  const rows = [
    row('Visits to whosout.co', f.visits, undefined, `${Number(f.views).toLocaleString()} pages viewed`),
    row('Tapped Download on the App Store', f.taps, f.visits, 'Includes whosout.co/get links in shared texts and posters'),
    `<tr><td>Installed<br><small style="color:var(--soft);font-weight:700">Only Apple has this</small></td><td colspan="2" style="text-align:right"><a href="https://appstoreconnect.apple.com/analytics" target="_blank" rel="noopener">App Store Connect</a></td></tr>`,
    row('Made an account', f.accounts, f.taps, 'Percent of taps; installs from the App Store search skip the taps'),
    row('Set up a family', f.families, f.accounts, ''),
    row('Family posted a Ping', f.pinged, f.families, 'Of the families set up in this range'),
  ];
  const since = f.visitsSince ? '' : ' Visits are counted from December 17, 2026, so earlier days show none.';
  return `<div class="panel"><h3>Download funnel</h3><p class="sub" style="margin:0 0 8px">${picked ? `The last ${days} days` : 'Since launch'}, from a visit to a family’s first Ping. Each percentage is of the step before.${since}</p><table><tbody>${rows.join('')}</tbody></table></div>`;
}
/** Which states and cities families join from, by the home city they typed (convex/lib/familyCities.ts). */
function citiesView(c, days, picked) {
  if (!c) return ''; // missing until the app's backend sends it
  const rows = [...c.states, { name: 'No home city given', cities: [], ...c.notGiven }].filter((s) => s.total);
  // Since launch, joined and total are the same number, so one column is enough.
  const key = picked ? 'joined' : 'total';
  const top = Math.max(1, ...rows.map((s) => s[key]));
  const nums = (x, tag) => (picked ? `<td style="text-align:right"><${tag}>${x.joined ? `+${x.joined.toLocaleString()}` : '0'}</${tag}></td>` : '') + `<td style="text-align:right"><${tag}>${x.total.toLocaleString()}</${tag}></td>`;
  const body = rows.map((s) => `<tr><td><b>${esc(s.name || 'No state typed')}</b></td><td style="width:26%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${Math.round((s[key] / top) * 100)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td>${nums(s, 'b')}</tr>`
    + s.cities.map((x) => `<tr><td style="padding-left:24px">${esc(x.city)}</td><td></td>${nums(x, 'span')}</tr>`).join('')).join('');
  return `<div class="panel"><h3>Where families join from</h3><p class="sub" style="margin:0 0 8px">Families by the home city they typed. It’s optional, and never comes from a phone’s location. If a family changes its city, it moves here too.</p>${rows.length ? `<div style="max-height:560px;overflow:auto"><table><thead><tr><th>State and city</th><th></th>${picked ? `<th style="text-align:right">Joined in ${days} days</th>` : ''}<th style="text-align:right">All families</th></tr></thead><tbody>${body}</tbody></table></div>` : '<p class="sub" style="margin:0">No families yet.</p>'}</div>`;
}
/** The places families enter most (convex/lib/topPlaces.ts). Homes and street addresses arrive only as counts. */
function topPlacesView(t) {
  if (!t) return ''; // missing until the app's backend sends it
  const n = (x, one, many) => `${x.toLocaleString()} ${x === 1 ? one : many}`;
  const top = Math.max(1, ...t.places.map((p) => Math.max(p.pings, p.families)));
  const body = t.places.map((p) => `<tr><td><b>${esc(p.name)}</b>${p.area ? `<br><span class="sub">${esc(p.area)}</span>` : ''}</td><td style="width:22%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${Math.round((Math.max(p.pings, p.families) / top) * 100)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td><td style="text-align:right"><b>${p.pings.toLocaleString()}</b></td><td style="text-align:right">${p.families.toLocaleString()}</td></tr>`).join('');
  const hidden = [t.hidden.typed && n(t.hidden.typed, 'place', 'places') + ' typed in by only one or two families, or that sound like a home', t.hidden.addresses && n(t.hidden.addresses, 'street address', 'street addresses')].filter(Boolean).join(', and ');
  const notes = [t.more && `${n(t.more, 'more place', 'more places')} below these.`, hidden && `Not named, to keep homes private: ${hidden}.`].filter(Boolean).join(' ');
  return `<div class="panel"><h3>Most-entered places</h3><p class="sub" style="margin:0 0 8px">Across all families, whatever dates are picked above. Pings are deleted a week after they end, so totals start from the week before December 29, 2026. Families are those with a Ping there in the last week, plus any that typed the place in themselves.</p>${body ? `<div style="max-height:560px;overflow:auto"><table><thead><tr><th>Place</th><th></th><th style="text-align:right">Pings</th><th style="text-align:right">Families</th></tr></thead><tbody>${body}</tbody></table></div>` : '<p class="sub" style="margin:0">No places to name yet.</p>'}${notes ? `<p class="sub" style="margin:8px 0 0">${notes}</p>` : ''}</div>`;
}
/** "Invite 10": how much people share, what comes of it, and who gets to 10 (convex/inviteGame.ts). */
function inviteGameView(g, days, picked) {
  if (!g) return ''; // missing until the app's backend sends it
  const pct = (n, of) => (of ? Math.min(100, Math.round((n / of) * 100)) : 0);
  const num = (n) => Number(n).toLocaleString();
  const key = picked ? 'range' : 'all';
  const bar = (n, top) => `<td style="width:30%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${pct(n, top)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td>`;
  const row = (label, help, n, top, extra) => `<tr><td>${esc(label)}${help ? `<br><small style="color:var(--soft);font-weight:700">${esc(help)}</small>` : ''}</td>${bar(n, top)}<td style="text-align:right;white-space:nowrap"><b>${num(n)}</b>${extra ? ` <small style="color:var(--soft)">${esc(extra)}</small>` : ''}</td></tr>`;
  const top = Math.max(1, g.shares[key], g.opens[key], g.taps[key], g.joins[key]);
  const flow = [
    row('Invites shared', 'Times someone sent or copied their invite from the app', g.shares[key], top),
    row('Invite page opened', 'Visits to whosout.co/invite. One text to a group can be opened many times', g.opens[key], top),
    row('Tapped Download on the App Store', 'From the invite page', g.taps[key], top),
    row('Friends joined', 'New families set up with a friend’s code', g.joins[key], top, g.shares[key] ? `${(g.joins[key] / g.shares[key]).toFixed(1)} per share` : ''),
    row('Finished: got to 10', 'Won a year of Plus and the Hoo Crew', g.winners[key], top),
  ];
  const p = g.progress, most = Math.max(1, g.players);
  const people = [
    row('Shown the game', '', g.offered, Math.max(1, g.offered)),
    row('Playing, or shared or won', '', g.players, Math.max(1, g.offered), `${pct(g.players, g.offered)}%`),
    row('Shared at least once', '', g.sharers, Math.max(1, g.offered), g.sharers ? `${(g.shares.all / g.sharers).toFixed(1)} shares each` : ''),
    row('Said not for me, or stopped', '', g.notPlaying, Math.max(1, g.offered), `${pct(g.notPlaying, g.offered)}%`),
    row('Hid it from Today', '', g.hidden, Math.max(1, g.offered)),
  ];
  const how = [['none', 'No friends yet'], ['few', '1 to 3 friends'], ['half', '4 to 6 friends'], ['close', '7 to 9 friends'], ['won', 'Got to 10']].map(([k, l]) => row(l, '', p[k], most, `${pct(p[k], most)}%`));
  const via = [['text', 'Messages'], ['mail', 'Mail'], ['copy', 'copied'], ['other', 'other apps']].filter(([k]) => g.via[k]).map(([k, l]) => `${num(g.via[k])} ${l}`).join(', ');
  return `<div class="panel"><h3>Invite 10</h3><p class="sub" style="margin:0 0 8px">Get 10 new people onto Whosout, win Plus and the Hoo Crew for a year. ${picked ? `The last ${days} days` : 'Since launch'}.</p><table><tbody>${flow.join('')}</tbody></table>
  <h3 style="margin:18px 0 6px">Who’s playing</h3><p class="sub" style="margin:0 0 8px">People, since launch.${via ? ` How they shared: ${esc(via)}.` : ''}</p><table><tbody>${people.join('')}</tbody></table>
  <h3 style="margin:18px 0 6px">How far they’ve got</h3><p class="sub" style="margin:0 0 8px">Everyone playing, since launch. Winners show in the Families tab with the day their year ends.</p><table><tbody>${how.join('')}</tbody></table></div>`;
}
/** Who watched the New Year's ball drop in the app (convex/ballDrop.ts). */
function ballDropView(b) {
  if (!b) return '';
  const top = Math.max(1, b.countdown.people, b.landed.people, b.replay.people);
  const row = (label, c, help) => `<tr><td>${esc(label)}<br><small style="color:var(--soft);font-weight:700">${esc(help)}</small></td><td style="width:30%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${Math.round((c.people / top) * 100)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td><td style="text-align:right;white-space:nowrap"><b>${c.people.toLocaleString()}</b> ${c.people === 1 ? 'person' : 'people'}<br><small style="color:var(--soft);font-weight:700">${c.families.toLocaleString()} ${c.families === 1 ? 'family' : 'families'}</small></td></tr>`;
  const rows = [
    row('Watched the countdown', b.countdown, 'The full screen was up in the last ten seconds before noon'),
    row('Saw the ball land', b.landed, 'Stayed on it until noon'),
    row('Played the fireworks after', b.replay, 'Opened it after noon, through January 2'),
  ];
  const none = top === 1 && !b.countdown.people && !b.landed.people && !b.replay.people;
  return `<div class="panel"><h3>New Year’s ball drop</h3><p class="sub" style="margin:0 0 8px">Who watched it in the app on December 31, at noon on their own clock. Each person counts once per line, whatever the date range above.${none ? ' Nobody yet: the numbers start on December 31.' : ''}</p><table><tbody>${rows.join('')}</tbody></table></div>`;
}
/** New-family onboarding: accounts made since it went live, step by step, plus skips. */
function onboardingView(o) {
  if (!o) return '';
  const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
  const row = (label, n, of, help) => `<tr><td>${esc(label)}${help ? `<br><small style="color:var(--soft);font-weight:700">${esc(help)}</small>` : ''}</td><td style="width:38%"><div style="background:var(--line);border-radius:99px;height:10px"><div style="width:${pct(n, of)}%;background:#2F6E55;border-radius:99px;height:10px"></div></div></td><td style="text-align:right;white-space:nowrap"><b>${Number(n).toLocaleString()}</b> <small style="color:var(--soft)">${pct(n, of)}%</small></td></tr>`;
  const a = o.accounts, f = o.families;
  const steps = [
    ['Saw “You’re all set”', o.allSetShown, a, 'The last setup step'],
    ['Finished it', o.allSetDone, a, ''],
    ['Turned on notifications there', o.pushYes, a, ''],
    ['Said yes to tips', o.tipsYes, a, 'The box starts unticked'],
    ['Family started or joined a circle', o.inCircle, f, 'Getting started, step 1'],
    ['Another family joined their circle', o.withFriend, f, 'Step 2'],
    ['Family posted a first Ping', o.firstPing, f, 'Step 3'],
    ['Family did all three', o.allDone, f, ''],
  ];
  const skips = [
    ['Skipped notifications (“Let’s go” without them)', o.pushSkip, a],
    ['Said no to tips', o.tipsNo, a],
    ['Hid the getting-started card', o.cardHidden, o.cardShown || a],
    ['Hid “add a grown-up”', o.grownUpHidden, o.grownUpShown || a],
    ['Got the “just you so far” warning when posting', o.soloWarned, a],
  ];
  // How soon families post (missing until the app's backend sends it).
  const w = o.soon;
  const soon = w ? [
    ['Within a day of joining', w.sameDay, ''],
    ['1 to 2 days after', w.days1to2, ''],
    ['3 to 5 days after', w.days3to5, ''],
    ['6 days or later', w.later, ''],
    ['Not yet, joined in the last 6 days', w.notYetNew, 'Still early'],
    ['Not yet, joined longer ago', w.notYet, ''],
  ] : [];
  const since = esc(new Date(o.since + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }));
  return `<div class="panel"><h3>New-family onboarding</h3><p class="sub" style="margin:0 0 8px">Accounts made since ${since}: <b>${a.toLocaleString()}</b> accounts in <b>${f.toLocaleString()}</b> families. Each counts once, whatever the date range above. Percentages are of those accounts, or of families for the circle steps.</p>`
    + `<table><tbody>${steps.map(([l, n, of, h]) => row(l, n, of, h)).join('')}</tbody></table>`
    + (w ? `<h3 style="margin:16px 0 6px">How soon families post a first Ping</h3><table><tbody>${soon.map(([l, n, h]) => row(l, n, w.families, h)).join('')}</tbody></table>` : '')
    + `<h3 style="margin:16px 0 6px">Skips</h3><table><tbody>${skips.map(([l, n, of]) => row(l, n, of, '')).join('')}</tbody></table>`
    + `<p class="sub" style="margin:8px 0 0">Invites shared from the invite sheet: <b>${Number(o.inviteShared).toLocaleString()}</b>. Card skips are a share of the accounts that saw the card.</p></div>`;
}
const favs = (n) => (n >= 1000 ? '1,000+' : n.toLocaleString()); // the backend stops counting at 1,000
V.analytics = () => {
  const st = S.stats;
  fetchStats();
  const range = `<div class="seg" style="background:var(--line);display:inline-flex">${[7, 30, 90].map((n) => `<button data-act="statDays" data-n="${n}" class="${st.days === n ? 'on' : ''}" style="color:var(--ink)">${n} days</button>`).join('')}</div>`;
  const head = (S.pid || !S.me?.isAdmin ? '' : appView()) + `<div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>${S.pid ? 'Analytics' : 'Claimed businesses'}</h2>${range}</div><p class="sub">${S.pid ? 'How families used Whosout at your place. Totals only: we never share which families.' : 'Every business together. Totals only.'}</p>`;
  const d = st.data;
  if (!d) return head + '<p class="sub">Loading…</p></div>';
  const hasFamilies = typeof d.families === 'number'; // missing until the app's backend sends it
  const tiles = `<div class="stats${hasFamilies ? ' three' : ''}">${METRICS.map(([k, l, help]) => `<button class="stat ${st.metric === k ? 'on' : ''}" data-act="statMetric" data-k="${k}" title="${esc(help)}"><b>${d.totals[k].toLocaleString()}</b><span>${l}</span></button>`).join('')}${hasFamilies ? `<div class="stat fixed"><b>${d.families.toLocaleString()}</b><span>${DIFFERENT}</span></div>` : ''}</div>`;
  const tilesNote2 = `<p class="sub" style="margin:10px 0 0"><b>What counts as a join?</b> Another family tapping “On our way”, “Might come” or “We’re here too” on a Ping. Each family counts once per Ping, even if they switch between them. Shares are the circles a Ping went to.</p>`
    + `<p class="sub" style="margin:10px 0 0"><b>Times shared with families</b> adds up the other families each Ping was shared with, so a family counts again for every Ping.${hasFamilies ? ` <b>${DIFFERENT}</b> counts each family once in the dates you picked${S.pid ? '' : ', even if it was at more than one business'}. It started counting on ${DIFFERENT_SINCE}, so it leaves out families reached only before then.` : ''} Neither one means they opened the Ping.</p>`;
  const ml = METRICS.find((x) => x[0] === st.metric);
  const chart = `<h3 style="margin:18px 0 6px">${esc(ml[1])} per day</h3><p class="sub" style="margin:0 0 8px">${esc(S.pid ? ml[2] : ml[2].replace('your place', 'claimed places').replace('your event', 'event'))}. Days are in UTC.</p>${bars(d.daily, st.metric)}</div>`;
  let more = '';
  // Families who have it as a favorite now, not in the dates picked. Null for a group with no place; missing until the app's backend sends it.
  if (S.pid && typeof d.favorites === 'number') more = `<div class="panel"><h3 style="display:flex;align-items:center;gap:8px"><img src="/assets/icons/star.svg" alt="" width="28" height="28">${favs(d.favorites)} family ${d.favorites === 1 ? 'favorite' : 'favorites'}</h3><p class="sub" style="margin:0">${d.favorites ? 'Families who saved your place as a favorite in the app, as of today. While your listing is on, families see this number on your profile.' : 'When families save your place as a favorite in the app, the count shows here and on your profile.'} We never share which families.</p></div>`;
  if (d.events) more += `<div class="panel"><h3>Event link taps</h3>${d.events.length ? `<table><thead><tr><th>Event</th><th>Date</th><th style="text-align:right">Taps</th></tr></thead><tbody>${d.events.map((e) => `<tr><td>${esc(e.title)}${e.over ? ' <span class="tag">Ended</span>' : ''}</td><td>${esc(dayLabel(e.startsAt))}</td><td style="text-align:right"><b>${e.clicks}</b></td></tr>`).join('')}</tbody></table>` : '<p class="sub" style="margin:0">No events with links yet. Add a link to an event and taps show here.</p>'}</div>`;
  const hasFavorites = !!d.businesses?.some((b) => b.favorites !== undefined);
  if (d.businesses) more = `<div class="panel"><h3>By business</h3><div style="overflow-x:auto"><table><thead><tr><th>Business</th>${METRICS.map(([, l]) => `<th style="text-align:right">${l}</th>`).join('')}${hasFamilies ? `<th style="text-align:right">${DIFFERENT}</th>` : ''}${hasFavorites ? '<th style="text-align:right">Family favorites</th>' : ''}</tr></thead><tbody>${d.businesses.map((b) => `<tr><td><b>${esc(b.name)}</b>${b.pendingApproval ? ' <span class="tag y">Needs verifying</span>' : b.paused ? ' <span class="tag">Paused</span>' : ''}</td>${METRICS.map(([k]) => `<td style="text-align:right">${b[k].toLocaleString()}</td>`).join('')}${hasFamilies ? `<td style="text-align:right">${(b.families ?? 0).toLocaleString()}</td>` : ''}${hasFavorites ? `<td style="text-align:right">${typeof b.favorites === 'number' ? favs(b.favorites) : '–'}</td>` : ''}</tr>`).join('')}</tbody></table></div></div>`;
  return head + tiles + tilesNote2 + chart + more;
};

// ---------- Families (Whosout admins only): Plus and Hoo Crew advocates. convex/familyAdmin.ts ----------
async function fetchFamilies() {
  try { S.fam.data = await call('query', 'familyAdmin:overview', { token: S.token, ...(S.fam.search ? { search: S.fam.search } : {}) }); }
  catch (x) { flash(x.message); }
}
// A family's picture. The app stores an emoji as its key (AVATAR_EMOJIS in convex/lib/plus.ts); we draw the brand picture for it.
const PICTURES = { '🦉': 'owl', '🦊': 'fox', '🐻': 'bear', '🐼': 'panda', '🐨': 'koala', '🐯': 'tiger', '🦁': 'lion', '🐸': 'frog', '🐵': 'monkey', '🐶': 'dog', '🐱': 'cat', '🐰': 'bunny', '🦄': 'unicorn', '🐝': 'bee', '🐞': 'ladybug', '🦋': 'butterfly', '🐢': 'turtle', '🐙': 'octopus', '🐳': 'whale', '🦖': 'dino', '🌻': 'sunflower', '🌈': 'rainbow', '⭐': 'star', '🌙': 'moon', '☀️': 'sun', '🍀': 'clover', '🌵': 'cactus', '🍉': 'watermelon', '🍓': 'strawberry', '🍕': 'pizza', '🧁': 'cupcake', '🍦': 'ice-cream', '⚽': 'soccer', '🏀': 'basketball', '⚾': 'baseball', '🎨': 'paints', '🎸': 'guitar', '🚀': 'rocket', '🚲': 'bike', '🏕️': 'tent', '🛝': 'playground', '🪁': 'kite', '🎈': 'balloon', '🧩': 'puzzle', '📚': 'books', '🏡': 'house', '❤️': 'heart-red', '💛': 'heart-yellow', '💚': 'heart-green', '💙': 'heart-blue' };
const famFace = (f) => {
  const pic = f.face && PICTURES[f.face.emoji];
  return `<span style="display:inline-flex;flex:none;width:40px;height:40px;border-radius:50%;background:${pic ? '#B5D9C1' : '#2F6E55'};color:#fff;align-items:center;justify-content:center;font:800 18px var(--display)">${pic ? `<img src="/assets/pictures/${pic}.svg" alt="" width="30" height="30">` : esc(f.name.replace(/^The /, '').charAt(0))}</span>`;
};
function famRow(f) {
  const who = f.people.map((p) => esc(p.name) + (p.email ? ` <small style="color:var(--soft)">${esc(p.email)}${p.emailConfirmed === undefined ? '' : p.emailConfirmed ? ' (confirmed)' : ' (not confirmed)'}</small>` : '')).join(', ');
  const tags = (f.advocate ? `<span class="tag y"><img src="/assets/hoo-head.svg" alt="" width="20" height="20" style="vertical-align:-5px;margin:-4px 2px -4px -2px"> Hoo Crew since ${day(f.advocateSince)}${f.advocateUntil ? `, through ${day(f.advocateUntil)}` : ''}</span>` : '') + (f.plusSince ? `<span class="tag y">Plus free since ${day(f.plusSince)}</span>` : '') + (f.plusFrom ? `<span class="tag g">Plus through ${esc(f.plusFrom)}</span>` : '');
  const note = f.advocateNote || f.plusNote;
  const r = f.reach;
  const reach = r ? `<small>${r.openedAt ? `Opened the welcome email’s link ${day(r.openedAt)}` : 'Hasn’t opened the welcome email’s link yet'} · from their links: <b>${r.visits}</b> ${r.visits === 1 ? 'visit' : 'visits'}, <b>${r.taps}</b> App Store ${r.taps === 1 ? 'tap' : 'taps'} <span style="color:var(--soft)">(tag ${esc(r.ref)})</span></small>` : '';
  return `<div class="item"><div style="display:flex;gap:10px;align-items:flex-start">${famFace(f)}<div><b>${esc(f.name)}${tags}</b><small>${who || 'No grown-ups'}${f.homeCity ? ' · ' + esc(f.homeCity) : ''} · joined ${day(f.created)}${note ? ` · “${esc(note)}”` : ''}</small>${reach}</div></div>
  <div class="acts" style="margin:0">${f.advocate ? `<button class="btn sm ghost" data-act="famAdv" data-id="${f._id}" data-on="0" data-name="${esc(f.name)}">Remove from Hoo Crew</button>` : `<button class="btn sm" data-act="famAdv" data-id="${f._id}" data-on="1" data-name="${esc(f.name)}">Add to Hoo Crew</button>`}${f.advocate ? '' : f.plusSince ? `<button class="btn sm ghost" data-act="famPlus" data-id="${f._id}" data-on="0" data-name="${esc(f.name)}">Turn off Plus</button>` : `<button class="btn sm ghost" data-act="famPlus" data-id="${f._id}" data-on="1" data-name="${esc(f.name)}">Turn on Plus free</button>`}</div></div>`;
}
V.families = () => {
  const d = S.fam.data;
  if (!d) return '<div class="panel"><p class="sub">Loading…</p></div>';
  const find = `<div class="panel"><h2>Find a family</h2><p class="sub">Search by family name, a grown-up’s name, or the exact email on their account. Then add them to the Hoo Crew (advocates: Plus free, new features early, and the badge) or turn on Plus free.</p><form id="ffs"><div class="row"><input id="fsq" minlength="2" required placeholder="The Parrotts, or someone@example.com" value="${esc(S.fam.search)}"><button class="btn" style="flex:none">Search</button></div></form>${d.results ? `<div class="list" style="margin-top:10px">${d.results.length ? d.results.map(famRow).join('') : '<p class="sub">No families match.</p>'}</div>` : ''}</div>`;
  const adv = `<div class="panel"><h2><img src="/assets/hoo-head.svg" alt="" width="40" height="40" style="vertical-align:-9px;margin:-4px 2px -4px -2px"> Hoo Crew (${d.advocates.length})</h2><p class="sub">Advocates get every Plus feature free, new features before anyone else, and the Hoo Crew badge. Each has a random link tag: visits and App Store taps from the links they share are counted against it (no names, just counts).</p><div class="list">${d.advocates.length ? d.advocates.map(famRow).join('') : '<p class="sub">Nobody yet. Find a family above to add them.</p>'}</div></div>`;
  const plus = `<div class="panel"><h2>Plus, free (${d.plus.length})</h2><p class="sub">Families you turned Plus on for who aren’t in the Hoo Crew.</p><div class="list">${d.plus.length ? d.plus.map(famRow).join('') : '<p class="sub">None.</p>'}</div></div>`;
  return find + adv + plus;
};

// ---------- Schools and PTAs (Whosout admins only). convex/schools.ts; the page itself is assets/school-admin.js ----------
// A school opens in its own portal, which takes this sign-in, and links back here with #schools.
const toSchools = location.hash === '#schools';
if (toSchools) history.replaceState(null, '', location.pathname);
async function fetchSchools() {
  try { S.schools = await q('schools:adminOrgs'); }
  catch (x) { flash(x.message); }
}
V.schools = () => (S.schools ? woSchools.page(S.schools) : '<div class="panel"><p class="sub">Loading…</p></div>');
const schools = woSchools.wire({
  m: (path, args) => m(path.includes(':') ? path : `schools:${path}`, args),
  act: (...a) => act(...a), flash, refresh,
  open: (id) => { location.href = `/schools/portal/?org=${id}`; },
});

// ---------- Importing events from a link (convex/eventLinks.ts) ----------
const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : when(ms); };
const shortUrl = (u) => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
function importPanel() {
  const links = S.d.eventLinks || [];
  const fail = S.impFail;
  const rows = links.map((l) => `<div class="item"><div style="min-width:0"><b class="ell" style="display:block">${esc(shortUrl(l.url))}</b><small>${l.kind ? esc(l.kind) + ' · ' : ''}${l.lastCheckedAt ? `Checked ${esc(ago(l.lastCheckedAt))}` : 'Not checked yet'}${l.lastFound != null ? ` · ${l.lastFound} upcoming ${l.lastFound === 1 ? 'event' : 'events'}` : ''} · New events ${l.autoPublish ? 'go live at once' : 'arrive as drafts'}</small>${l.lastError ? `<small style="display:block;color:#B3261E">${esc(l.lastError)}</small>` : ''}</div><div class="acts" style="margin:0"><button class="btn sm" data-act="checkLink" data-id="${l._id}">Check now</button><button class="btn sm ghost" data-act="autoPub" data-id="${l._id}" data-on="${l.autoPublish ? 0 : 1}">${l.autoPublish ? 'Use drafts' : 'Publish automatically'}</button><button class="btn sm ghost" data-act="removeLink" data-id="${l._id}">Remove</button></div></div>`).join('');
  const form = links.length >= 5 ? '' : `<form id="fimp"><label for="lu">${links.length ? 'Add another link' : 'Your events page or calendar link'}</label><div class="row"><input id="lu" type="url" inputmode="url" maxlength="500" required placeholder="https://yourplace.com/events" value="${esc(fail ? fail.url : '')}"><button class="btn" style="flex:none" id="impBtn">Import events</button></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" id="lap" style="width:auto">Publish new events right away</label><p class="sub" style="margin:4px 0 0">Leave this off to get new events as drafts you check and publish.</p></form>`;
  const req = fail ? `<div class="note err" style="margin-top:12px"><b>${esc(fail.message)}</b><br>We can read calendar feeds (iCal or Google Calendar links) and pages with built-in event data, which most Squarespace, Wix and Eventbrite pages have. If your site isn’t one of those, ask us and we’ll add it.</div>
    <form id="fir"><label for="irn">Anything we should know? (optional)</label><input id="irn" maxlength="500" placeholder="Our booking system is…"><div class="acts"><button class="btn">Request an integration</button><button type="button" class="btn ghost" data-act="impClear">Never mind</button></div></form>` : '';
  return `<div class="panel"><h2>Import from your website</h2><p class="sub">Paste the page where your events are listed, or a calendar link. We bring your upcoming events in now and check for new ones every morning, or press Check now any time. If you edit an imported event here, your changes stick.</p>${rows ? `<div class="list">${rows}</div>` : ''}${form}${req}</div>`;
}
const importDone = (r, verb) => {
  const parts = [r.added && `${r.added} new`, r.updated && `${r.updated} changed`, r.removed && `${r.removed} removed`].filter(Boolean);
  return parts.length ? `${verb}: ${parts.join(', ')}.` : `${verb}: everything is up to date (${r.found} upcoming).`;
};

const TABS_MEMBER = [['listing', 'Listing'], ['brand', 'Brand'], ['events', 'Events'], ['team', 'Team'], ['billing', 'Billing'], ['analytics', 'Analytics'], ['activity', 'Activity']];
const TABS_ADMIN = [['queue', 'Approvals'], ['claims', 'Claim requests'], ['partners', 'Businesses'], ['schools', 'Schools'], ['families', 'Families'], ['analytics', 'Analytics'], ['activity', 'All activity'], ['security', 'Sign-in security']];

/** Place search results with checkboxes. mode 'add' picks for a new business; 'link' links to the open one. */
function placeResults(mode) {
  const box = $('pres');
  if (!box) return;
  const rows = S.add.results;
  if (!rows.length) { box.innerHTML = S.add.searched ? '<p class="sub">No saved places match. Families save places when they post, so a brand-new venue may not be there yet: add the business now and link places later from its Listing tab.</p>' : ''; return; }
  box.innerHTML = rows.map((p) => {
    const mine = mode === 'link' && p.partnerId === S.pid;
    const taken = p.partnerId && !mine;
    const label = `${esc(p.name)} <small style="color:var(--soft)">${esc(p.area)} · ${esc(p.category)}${taken ? ' · belongs to ' + esc(p.partnerName || 'another business') : ''}${mine ? ' · already linked' : ''}</small>`;
    return mode === 'link'
      ? `<div class="item"><div>${label}</div>${taken || mine ? '' : `<button type="button" class="btn sm" data-act="linkPlace" data-id="${p._id}">Link</button>`}</div>`
      : `<label class="item" style="justify-content:flex-start;margin:0;font-weight:700"><input type="checkbox" data-place="${p._id}" ${S.add.picked.has(p._id) ? 'checked' : ''} ${taken ? 'disabled' : ''}>${label}</label>`;
  }).join('');
}

const LOG_PAGE = 10;
async function fetchLog() {
  const L = S.log, key = L.key;
  try {
    const r = await q('activity', { ...(S.pid ? { partnerId: S.pid } : {}), paginationOpts: { numItems: LOG_PAGE, cursor: L.cursors[L.i] } });
    if (L.key !== key) return;
    Object.assign(L, { rows: r.page, next: r.continueCursor, done: r.isDone });
  } catch (x) { if (L.key === key) L.rows = []; flash(x.message); }
  if (S.tab === 'activity') render();
}

function render() {
  const signed = !!S.me;
  // Whosout admins (PARTNER_ADMIN_EMAILS) see "Admin" in the header, not "for Business".
  $('hsub').textContent = S.me?.isAdmin ? 'Admin' : 'for Business';
  document.title = S.me?.isAdmin ? 'Whosout Admin' : 'Whosout for businesses: sign in';
  $('signin').classList.toggle('hide', signed);
  $('who').classList.toggle('hide', !signed);
  // Whosout admins owe a second step (assets/two-factor.js). Nothing else shows until it's done.
  const step2 = !!S.me?.secondFactor;
  woTwoFactor.gate(S.me, { q, m, done: load });
  const needsTerms = signed && !S.me.termsAccepted;
  $('terms').classList.toggle('hide', !needsTerms);
  const nothing = signed && !step2 && !needsTerms && !S.me.partners.length && !S.me.isAdmin && !sessionStorage.getItem('whosout-invite');
  $('none').classList.toggle('hide', !nothing);
  $('app').classList.toggle('hide', !signed || nothing || needsTerms || step2);
  if (step2) { $('whoami').textContent = S.me.email; $('pick').classList.add('hide'); return; }
  if (needsTerms) { $('whoami').textContent = S.me.email; $('pick').classList.add('hide'); return; }
  if (!signed) {
    const inv = sessionStorage.getItem('whosout-invite');
    $('signinSub').textContent = inv ? 'You’ve been invited. Sign in with the email address the invite was sent to, and we’ll add you to the team.' : 'We email you a 6-digit code. No password to remember.';
    return;
  }
  if (nothing) return;
  $('whoami').textContent = S.me.email;
  const opts = S.me.partners.filter((p) => p.role !== 'admin' || S.me.isAdmin);
  $('pick').innerHTML = (S.me.isAdmin ? '<option value="">Super admin: all businesses</option>' : '') + opts.map((p) => `<option value="${p._id}" ${p._id === S.pid ? 'selected' : ''}>${esc(p.name)}${p.role !== 'admin' ? '' : ' (as Whosout)'}</option>`).join('');
  $('pick').classList.toggle('hide', opts.length < 2 && !S.me.isAdmin);
  const tabs = S.pid ? TABS_MEMBER.filter(([k]) => k !== 'billing' || isOwner()) : TABS_ADMIN;
  if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
  const queueN = S.admin?.queue.length || 0;
  const newSchools = S.schools?.filter((o) => o.pendingApproval).length || 0;
  $('tabs').classList.toggle('am', !S.pid);
  $('main').classList.toggle('am', !S.pid);
  $('tabs').innerHTML = (S.pid ? '' : '<div class="lab">Super admin</div>') + tabs.map(([k, l]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${l}${k === 'queue' && queueN ? `<span class="badge">${queueN}</span>` : ''}${k === 'claims' && S.admin?.claims.length ? `<span class="badge">${S.admin.claims.length}</span>` : ''}${k === 'schools' && newSchools ? `<span class="badge">${newSchools}</span>` : ''}${k === 'brand' && S.d?.pending.length ? '<span class="badge">Waiting</span>' : ''}${k === 'billing' && S.bill && S.bill.enabled && S.bill.verified && !S.bill.free && !S.bill.account?.live ? '<span class="badge">Set up</span>' : ''}</button>`).join('');
  const nameAsk = S.pid && S.d?.me.role !== 'admin' && !S.me.name ? `<div class="panel"><form id="fy"><label for="yn">Your name, so your team knows who changed what</label><div class="row"><input id="yn" maxlength="40" required placeholder="First and last name"><button class="btn" style="flex:none">Save</button></div></form></div>` : '';
  if ((S.pid && !S.d) || (!S.pid && !S.admin)) { $('main').innerHTML = '<div class="panel"><p class="sub">Loading…</p></div>'; return; }
  const p0 = S.pid && S.d?.partner;
  const asAdmin = S.pid && S.d?.me.role === 'admin';
  const pend = p0 && p0.pendingApproval ? `<div class="panel ${asAdmin ? 'adm' : 'pend'}"><h3>Waiting for verification</h3><p class="sub" style="margin-bottom:0">${S.d.me.role === 'admin' ? 'Signed up on whosout.co/business. Check it’s really them, link its places, then verify it on the Businesses tab. They can’t pay until you do.' : `Thanks for signing up! We’ll check ${esc(p0.name)} is really yours, usually with a quick call, then turn on your card. Families don’t see your listing until then, so set it up now. Nothing is charged until you’re verified${isOwner() ? ', then you pick your plan under Billing' : ''}.`}</p></div>` : '';
  const off = p0 && p0.listing === 'unpaid' ? `<div class="panel ${asAdmin ? 'adm' : 'pend'}"><h3>Your Claimed card is off</h3><p class="sub" style="margin-bottom:0">${S.d.me.role === 'admin' ? 'Not paying and not on free, so its places show the standard Ping card. Use Turn on free on the Businesses tab to skip payment.' : `Families see the standard Ping card at ${esc(p0.name)} until a plan is active${isOwner() ? '. Pick one under Billing to turn your card on' : '. An owner can pick one under Billing'}. You can keep setting up your listing in the meantime.`}</p></div>` : '';
  // A Whosout admin looking at one business: say so, since most of the page is what the business sees.
  const viewing = asAdmin ? `<div class="note" style="margin:0 0 16px;background:light-dark(#EEEFFB,#25253a)"><span class="tag a" style="margin:0 6px 0 0">Super admin</span>You’re viewing ${esc(p0.name)} as Whosout. Panels marked <b>Super admin only</b> are just for you; the rest is what the business sees.</div>` : '';
  $('main').innerHTML = (S.flash || '') + viewing + pend + off + nameAsk + V[S.tab]();
  S.flash = '';
  if (S.tab === 'security') woTwoFactor.panel($('secPanel'), { q, m });
  $('aside').classList.toggle('hide', !S.pid);
  if (S.pid) {
    const lst = S.d.partner.listing;
    $('aside').style.opacity = lst === 'paused' || lst === 'unpaid' ? 0.5 : 1;
    $('asideNote').textContent = lst === 'paused' ? 'Paused by Whosout: Pings here show the normal card for now.' : lst === 'unpaid' ? 'How your card will look once a plan is active. Until then, Pings here show the standard card.' : S.d.partner.group ? 'How your events look in the app. Brand changes show here once approved.' : 'How a family’s Ping at your place looks in the app. Brand changes show here once approved.';
    card();
  }
}

function flash(text, ok) {
  S.flash = `<div class="note ${ok ? 'ok' : 'err'}" role="status">${esc(text)}</div>`;
  if (S.me) render();
  else $('smsg').innerHTML = S.flash;
}

async function act(fn, okText) {
  try {
    await fn();
    await refresh();
    if (okText) flash(okText, true);
  } catch (e) { flash(e.message); }
}

// "The Wunderlichs" reads as "the Wunderlichs" inside a sentence.
const the = (n) => n.replace(/^The /, 'the ');

// ---------- Events ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; if (S.tab === 'activity') S.log.key = ''; render(); return; }
  if (b.dataset.view) { S.view = b.dataset.view; S.evPage = 0; card(); return; }
  if (b.dataset.ev) { S.evPage += Number(b.dataset.ev); card(); return; }
  if (b.id === 'out') { m('signOut').catch(() => {}); signedOut(); return; }
  if (b.id === 'again') { $('f2').classList.add('hide'); $('f1').classList.remove('hide'); $('em').focus(); return; }
  if (schools.click(b)) return;
  const id = b.dataset.id;
  const A = {
    cancelChange: () => act(() => m('cancelChange', { changeId: id })),
    removeHeader: () => act(() => m('removeHeader', { partnerId: S.pid }), 'Sent. The header image stays until Whosout approves.'),
    togglePub: () => act(() => m('setEventPublished', { eventId: id, published: b.dataset.pub === '1' })),
    editEvent: () => { S.editEv = id; render(); $('evForm').scrollIntoView({ block: 'start' }); $('et').focus(); },
    cancelEdit: () => { S.editEv = null; render(); },
    delEvent: async () => (await woConfirm({ title: 'Delete this event?', body: 'Families won’t see it anymore.', ok: 'Delete', cancel: 'Keep it' })) && act(() => m('deleteEvent', { eventId: id })),
    pubDrafts: async () => (await woConfirm({ title: 'Publish every draft?', body: 'They show in the app right away.', ok: 'Publish', cancel: 'Not yet' })) && act(async () => { const n = await m('eventLinks:publishDrafts', { partnerId: S.pid }); flash(`Published ${n} ${n === 1 ? 'event' : 'events'}.`, true); }),
    checkLink: async () => { b.disabled = true; b.textContent = 'Checking…'; try { const r = await ac('eventLinks:checkNow', { linkId: id }); await refresh(); flash(importDone(r, 'Checked'), true); } catch (x) { await refresh().catch(() => {}); flash(x.message); } },
    autoPub: () => act(() => m('eventLinks:setAutoPublish', { linkId: id, autoPublish: b.dataset.on === '1' }), b.dataset.on === '1' ? 'New events from this link will go live at once.' : 'New events from this link will arrive as drafts.'),
    removeLink: async () => (await woConfirm({ title: 'Stop importing from this link?', body: 'Its drafts are deleted. Published events stay.', ok: 'Stop importing', cancel: 'Keep it' })) && act(() => m('eventLinks:removeLink', { linkId: id }), 'Removed.'),
    impClear: () => { S.impFail = null; render(); },
    closeReq: () => act(() => m('eventLinks:closeIntegrationRequest', { requestId: id }), 'Marked done.'),
    remove: async () => (await woConfirm(b.dataset.self === '1' ? { title: 'Leave this team?', body: 'You’ll lose access right away.', ok: 'Leave', cancel: 'Stay' } : { title: 'Remove this person?', body: 'Their access ends right away.', ok: 'Remove', cancel: 'Keep them' })) && act(() => m('removeMember', { memberId: id })).then(() => b.dataset.self === '1' && load()),
    resend: () => act(() => m('resendInvite', { inviteId: id }), 'Sent a new link. The old one no longer works.'),
    cancelInv: () => act(() => m('cancelInvite', { inviteId: id })),
    approve: () => act(() => m('approveChange', { changeId: id }), 'Approved. It’s live in the app now.'),
    decline: async () => { const reason = await woAsk({ title: 'Decline this change?', body: 'Tell them why if you like. They get it by email.', placeholder: 'Reason (optional)', ok: 'Decline', tone: 'danger' }); if (reason !== null) act(() => m('declineChange', { changeId: id, reason }), 'Declined.'); },
    setupClaim: () => { S.add = { claim: S.admin.claims.find((c) => c._id === id), picked: new Set(), results: [], searched: false }; S.tab = 'partners'; render(); $('addPanel').scrollIntoView(); document.querySelector('[data-act=searchPlaces]')?.click(); },
    clearClaim: () => { S.add = { claim: null, picked: new Set(), results: [] }; render(); },
    declineClaim: async () => (await woConfirm({ title: 'Decline this claim?', body: 'It’s removed and nothing is set up. We don’t email them, so follow up yourself if you need to.', ok: 'Decline', cancel: 'Keep it' })) && act(() => m('declineClaim', { claimId: id }), 'Declined.'),
    searchPlaces: async () => {
      const mode = b.dataset.mode || 'add';
      try { S.add.results = await q('searchPlaces', { name: $('ps').value }); S.add.searched = true; placeResults(mode); }
      catch (x) { flash(x.message); }
    },
    linkPlace: () => act(() => m('setPlaces', { partnerId: S.pid, placeIds: [id] }), 'Linked. Pings there now get the Claimed card.'),
    unlinkPlace: async () => (await woConfirm({ title: 'Unlink this place?', body: 'Pings there go back to the standard card.', ok: 'Unlink', cancel: 'Keep it' })) && act(() => m('setPlaces', { partnerId: S.pid, placeIds: [id], release: true })),
    famAdv: async () => {
      if (b.dataset.on === '1') { const note = await woAsk({ title: `Add ${the(b.dataset.name)} to the Hoo Crew?`, body: 'They get the badge and free Plus. Grown-ups with an email get the welcome email.', placeholder: 'Note for you, like how they help (optional)', ok: 'Add to Hoo Crew', hoo: true }); if (note !== null) act(() => call('mutation', 'familyAdmin:setAdvocate', { token: S.token, familyId: id, on: true, note }), `${b.dataset.name} is in the Hoo Crew. Plus is on for them.`); }
      else if (await woConfirm({ title: `Remove ${the(b.dataset.name)} from the Hoo Crew?`, body: 'Their badge and free Plus end right away.', ok: 'Remove', cancel: 'Keep them' })) act(() => call('mutation', 'familyAdmin:setAdvocate', { token: S.token, familyId: id, on: false }), 'Removed.');
    },
    famPlus: async () => {
      if (b.dataset.on === '1') { const note = await woAsk({ title: `Turn on Plus free for ${the(b.dataset.name)}?`, body: 'They get Plus right away, with no payment.', placeholder: 'Note for you (optional)', ok: 'Turn on Plus' }); if (note !== null) act(() => call('mutation', 'familyAdmin:setPlus', { token: S.token, familyId: id, on: true, note }), 'Plus is on.'); }
      else if (await woConfirm({ title: `Turn off Plus for ${the(b.dataset.name)}?`, body: 'Their family emoji goes back to their letter.', ok: 'Turn off', cancel: 'Keep Plus' })) act(() => call('mutation', 'familyAdmin:setPlus', { token: S.token, familyId: id, on: false }), 'Plus is off.');
    },
    logPrev: () => { if (S.log.i > 0) { S.log.i--; S.log.rows = null; render(); fetchLog(); } },
    logNext: () => { if (!S.log.done) { S.log.cursors[S.log.i + 1] = S.log.next; S.log.i++; S.log.rows = null; render(); fetchLog(); } },
    comp: async () => (await (b.dataset.on === '1' ? woConfirm({ title: `List ${b.dataset.name} free?`, body: `Their Claimed card shows on Pings at their places, with no payment${b.dataset.pending === '1' ? '. This also verifies the business' : ''}.`, ok: 'Turn on free', tone: 'primary' }) : woConfirm({ title: `End the free listing for ${b.dataset.name}?`, body: 'Their places go back to the standard card unless they have a paid plan.', ok: 'End it', cancel: 'Keep free' }))) && act(() => m('setComped', { partnerId: id, comped: b.dataset.on === '1' }), b.dataset.on === '1' ? 'On free. The Claimed card is live.' : 'Free listing ended.'),
    pause: () => act(() => m('setPaused', { partnerId: id, paused: b.dataset.paused === '1' })),
    npo: () => act(() => m('setNonprofit', { partnerId: id, approved: b.dataset.on === '1' }), b.dataset.on === '1' ? 'Nonprofit rate approved. The owner is emailed.' : 'Done.'),
    statDays: () => { S.stats.days = Number(b.dataset.n); S.stats.key = ''; render(); },
    statMetric: () => { S.stats.metric = b.dataset.k; render(); },
    appDays: () => { S.app.days = Number(b.dataset.n); S.app.key = ''; render(); },
    appMetric: () => { S.app.metric = b.dataset.k; render(); },
    approveBiz: async () => (await woConfirm({ title: `Verify ${b.dataset.name}?`, body: 'We’ll email the owner to pick a plan. Their Claimed card goes live once they pay, or when you turn it on free.', ok: 'Verify', cancel: 'Not yet', tone: 'primary' })) && act(() => m('approveBusiness', { partnerId: id }), 'Verified.'),
    checkout: async () => { b.disabled = true; try { const r = await ac('partnerBilling:startCheckout', { partnerId: S.pid, plan: b.dataset.plan }); location.href = r.url; } catch (x) { b.disabled = false; flash(x.message); } },
    manageBilling: async () => { b.disabled = true; try { const r = await ac('partnerBilling:manageBilling', { partnerId: S.pid }); location.href = r.url; } catch (x) { b.disabled = false; flash(x.message); } },
  };
  if (A[b.dataset.act]) A[b.dataset.act]();
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'pick') { S.pid = t.value || null; S.tab = null; S.d = null; render(); refresh().catch((x) => flash(x.message)); return; }
  if (t.dataset.act === 'role') { act(() => m('setRole', { memberId: t.dataset.id, role: t.value })); return; }
  if (schools.change(t)) return;
  const cl = /^cl(\d)$/.exec(t.id);
  if (cl) { $('o' + cl[1]).disabled = $('x' + cl[1]).disabled = t.checked; return; }
  if (t.dataset.place) { if (t.checked) S.add.picked.add(t.dataset.place); else S.add.picked.delete(t.dataset.place); return; }
  const up = /^up_(logo|header)$/.exec(t.id);
  if (up && t.files[0]) {
    const f = t.files[0];
    if (!['image/png', 'image/jpeg'].includes(f.type) || f.size > 4e6) { flash('Use a PNG or JPG under 4 MB.'); return; }
    act(async () => {
      const url = await m('uploadUrl', { partnerId: S.pid });
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': f.type }, body: f });
      if (!res.ok) throw new Error('The upload didn’t go through. Try again.');
      const { storageId } = await res.json();
      await m('submitImage', { partnerId: S.pid, field: up[1], fileId: storageId });
    }, `Sent. Your new ${FN[up[1]]} goes live once Whosout approves it.`);
  }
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
  if (f.id === 'f2') {
    btn.disabled = true;
    try {
      const r = await call('mutation', 'signIn', { email: S.email, code: $('code').value });
      if (!r.ok) { flash(r.error); return; }
      S.token = r.token; localStorage.setItem(KEY, r.token);
      $('code').value = ''; $('smsg').innerHTML = '';
      await load();
    } catch (x) { flash(x.message); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'ffs') { S.fam.search = $('fsq').value.trim(); S.fam.data = S.fam.data && { ...S.fam.data, results: null }; await fetchFamilies(); render(); return; }
  if (schools.submit(f)) return;
  if (f.id === 'fa') {
    const colors = { sky: $('ac_sky').value.toUpperCase(), ground: $('ac_ground').value.toUpperCase(), sun: $('ac_sun').value.toUpperCase() };
    const owner = $('ao').value.trim();
    act(async () => {
      await m('createBusiness', { name: $('an').value, address: $('aa').value, colors, placeIds: [...S.add.picked], ...($('anp').checked ? { newPlace: { category: $('anc').value, area: $('ana').value } } : {}), ...(owner ? { ownerEmail: owner } : {}), ...(S.add.claim ? { claimId: S.add.claim._id } : {}) });
      S.add = { claim: null, picked: new Set(), results: [] };
      S.me = await q('me');
    }, owner ? 'Added. The owner invite is on its way.' : 'Added. Open it from the menu at the top to invite an owner or link more places.');
    return;
  }
  if (f.id === 'fbp') {
    act(() => m('addBusinessPlace', { partnerId: S.pid, category: $('bpc').value, area: $('bpa').value }), 'Added. Families can pick it now.');
    return;
  }
  if (f.id === 'ft') {
    btn.disabled = true;
    try { await m('acceptTerms', { version: S.me.termsVersion }); await load(); }
    catch (x) { flash(x.message); render(); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === 'fl') {
    const weekHours = DAYS.map((_, i) => ($('cl' + i).checked ? null : { open: $('o' + i).value, close: $('x' + i).value }));
    act(() => m('saveListing', { partnerId: S.pid, address: $('ad').value, tags: [0, 1, 2].map((i) => $('tg' + i).value), weekHours, timezone: $('tz').value, ...($('gc') ? { city: $('gc').value } : {}) }), 'Saved. It’s live on the card now.');
    return;
  }
  if (f.id === 'fc') {
    const colors = { sky: $('c_sky').value.toUpperCase(), ground: $('c_ground').value.toUpperCase(), sun: $('c_sun').value.toUpperCase() };
    act(() => m('submitColors', { partnerId: S.pid, colors }), 'Sent for approval.');
    return;
  }
  if (f.id === 'fn') { act(() => m('submitName', { partnerId: S.pid, name: $('nm').value }), 'Sent for approval.'); return; }
  if (f.id === 'fy') { act(async () => { await m('setMyName', { name: $('yn').value }); S.me = await q('me'); }); return; }
  if (f.id === 'fe') {
    // Read on the place's clock. An end before the start in the small hours runs past midnight
    // (a 9 PM to 1 AM event); any other end before the start is a slip, and the server says so.
    const startsAt = placeMs($('ed').value, $('es').value);
    let endsAt = placeMs($('ed').value, $('ee').value);
    if (endsAt <= startsAt && $('ee').value <= '06:00') endsAt = placeMs(nextDay($('ed').value), $('ee').value);
    const fields = { title: $('et').value, note: $('en').value, link: $('el').value, startsAt, endsAt, details: woEvent.read() };
    const editing = S.d.events.find((x) => x._id === S.editEv);
    if (editing) {
      act(async () => { await m('updateEvent', { eventId: editing._id, ...fields }); S.editEv = null; }, editing.published ? 'Saved. It’s changed in the app now.' : 'Saved.');
      return;
    }
    const published = e.submitter?.value === '1';
    act(() => m('addEvent', { partnerId: S.pid, ...fields, published }), published ? 'Published. It’s in the app now.' : 'Saved as a draft.');
    return;
  }
  if (f.id === 'fimp') {
    const url = $('lu').value, autoPublish = $('lap').checked, btn = $('impBtn');
    btn.disabled = true; btn.textContent = 'Reading…';
    try {
      const r = await ac('eventLinks:addLink', { partnerId: S.pid, url, autoPublish });
      S.impFail = r.ok ? null : { url, message: r.message };
      await refresh();
      if (r.ok) flash(r.added ? `Imported ${r.added} upcoming ${r.added === 1 ? 'event' : 'events'}${autoPublish ? '. They’re in the app now.' : ' as drafts. Check them below, then publish.'}` : `Saved. No upcoming events on that page right now; we’ll check every morning.`, true);
    } catch (x) { btn.disabled = false; btn.textContent = 'Import events'; flash(x.message); }
    return;
  }
  if (f.id === 'fir') {
    const url = S.impFail.url;
    act(async () => { await m('eventLinks:requestIntegration', { partnerId: S.pid, url, note: $('irn').value }); S.impFail = null; }, 'Sent. We’ll email you when we can read your events, and you can add the link then.');
    return;
  }
  if (f.id === 'fi') { act(() => m('invite', { partnerId: S.pid, email: $('ie').value, role: $('ir').value }), 'Invite sent. It works once and expires in 7 days.'); return; }
  if (f.id === 'fr') { act(() => m('adminInviteOwner', { partnerId: $('rp').value, email: $('re').value }), 'Owner invite sent.'); return; }
});

// An invite link: keep the token for after sign-in, and take it out of the address bar.
const params = new URLSearchParams(location.search);
if (params.get('invite')) {
  sessionStorage.setItem('whosout-invite', params.get('invite'));
  history.replaceState(null, '', location.pathname);
}
// Back from Stripe: open Billing and pull the latest from Stripe.
const billingBack = params.get('billing');
if (billingBack) { S.tab = 'billing'; history.replaceState(null, '', location.pathname); }
async function afterStripe() {
  if (!billingBack || !S.pid || !S.d || S.d.me.role === 'editor') return;
  if (billingBack === 'done') flash('Thanks! Your payment went through. It can take a moment to show here.', true);
  try { await ac('partnerBilling:refresh', { partnerId: S.pid }); S.bill = await q('partnerBilling:billing', { partnerId: S.pid }); S.tab = 'billing'; render(); } catch { /* the webhook catches up */ }
}
// Old #claim links: the signup form is on the main business page now.
if (location.hash === '#claim') location.replace('../#signup');
load().then(afterStripe);
})();
