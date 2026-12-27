/* One event, for people who were texted a link to it. Reads what the business or group published
   (whosout_app mobile/convex/events.ts, `shared`). School events and ones that are over come back
   as null, and then the page only offers to open the app, which knows what this family may see. */
(() => {
'use strict';
const CONVEX = window.WHOSOUT_CONVEX_URL || 'https://expert-donkey-696.convex.cloud';
const id = window.eventId;
const $ = (x) => document.getElementById(x);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iphone = /iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (/Android/i.test(navigator.userAgent)) $('android').hidden = false;

const OPEN = iphone && id ? `<a class="btn" id="open" href="parallel://event/${id}">Open in Whosout</a><p id="noapp" class="fine" hidden>Didn’t open? Whosout may not be on this phone yet. Get it from the App Store below.</p>` : '';

/** "Mon, Dec 28 · 11:30 AM to 1 PM", on the place's clock. */
function when(e) {
  const f = (ms, o) => new Date(ms).toLocaleString('en-US', { timeZone: e.timezone, ...o });
  const day = (ms) => f(ms, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = (ms) => f(ms, { hour: 'numeric', minute: '2-digit' }).replace(':00', '');
  return day(e.startsAt) === day(e.endsAt) ? `${day(e.startsAt)} · ${time(e.startsAt)} to ${time(e.endsAt)}` : `${day(e.startsAt)}, ${time(e.startsAt)} to ${day(e.endsAt)}, ${time(e.endsAt)}`;
}
const fact = (icon, title, sub) => `<li><img src="/assets/icons/${icon}.svg" alt=""><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span></li>`;
const webLink = (s) => { try { return /^https?:$/.test(new URL(s).protocol) ? s : null; } catch { return null; } };

function show(e) {
  if (!e) {
    $('card').innerHTML = `<h1>${id ? 'See this event in Whosout' : 'That link is missing its event'}</h1><p class="note">${id ? 'It may be over, or only for families at one school.' : 'Ask whoever sent it to text it again.'}</p>${OPEN}`;
  } else {
    document.title = `${e.title} · Whosout`;
    const { name, area, address } = e.where;
    const map = `https://maps.google.com/?q=${encodeURIComponent([name, address, area].filter(Boolean).join(', '))}`;
    const link = webLink(e.link);
    $('card').innerHTML = `<h1>${esc(e.title)}</h1><p class="host">${esc(e.host)}</p><p class="when">${esc(when(e))}</p>
      ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}
      <ul>${fact('map', `<a href="${esc(map)}" target="_blank" rel="noopener">${esc(name)}</a>`, esc([address, area].filter(Boolean).join(' · ')))}
      ${e.cost ? fact('ticket', esc(e.cost)) : ''}${e.ages ? fact('people', esc(e.ages)) : ''}
      ${link ? fact('calendar', `<a href="${esc(link)}" target="_blank" rel="noopener">Event page from ${esc(e.host)}</a>`) : ''}</ul>${OPEN}`;
  }
  $('open')?.addEventListener('click', () => {
    let left = false;
    const gone = () => { if (document.hidden) left = true; };
    document.addEventListener('visibilitychange', gone);
    setTimeout(() => { document.removeEventListener('visibilitychange', gone); if (!left && !document.hidden) $('noapp').hidden = false; }, 2000);
  });
}

if (!id) show(null);
else {
  fetch(`${CONVEX}/api/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'events:shared', args: { id }, format: 'json' }) })
    .then((r) => r.json())
    .then((r) => show(r.status === 'success' ? r.value : null))
    .catch(() => show(null));
}
})();
