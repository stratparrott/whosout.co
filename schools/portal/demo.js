/* The sample signup (whosout.co/schools/portal/?demo=1): the real portal page with a pretend backend.
   It stands in for mobile/convex/schools.ts in this browser tab only: no email is sent, nothing is saved,
   and reloading starts over. Keep the answers here in the same shape as the queries in schools.ts. */
(() => {
'use strict';
const D = window.WHOSOUT_DEMO = {}; // portal.js calls D.call and hands back D.portal
const CODE = '246810';
const DAY = 86400000;
const now = () => Date.now();
let n = 0;
const id = (p) => `${p}_${++n}`;
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
const fail = (msg) => { throw new Error(msg); };

const FAMILIES = [
  ['The Rosens', 'Dana', ['Maya']], ['The Okafors', 'Chidi', ['Leo', 'Ada']], ['The Parks', 'Jin', ['Theo']],
  ['The Garcias', 'Elena', ['Sofia']], ['The Millers', 'Sam', ['Owen']],
];
const db = { orgs: [], email: '', name: null, terms: false, admin: false, pendingSignup: null, sent: '' };

const addLog = (o, actor, action) => o.log.unshift({ at: now(), actor, action });
const makeOrg = (x) => ({ _id: id('org'), at: now(), website: '', pendingApproval: false, offerThrough: null, paused: false, freeMonths: null, freeUntil: null, freeEnded: false, comped: false, size: null, paidFrom: null, paidUntil: null, paidEnded: false, plusOn: false, events: [], links: [], payments: [], contact: null, team: [], invites: [], classes: [], log: [], ...x });
/** The same limits the real portal checks (mobile/convex/partnerPortal.ts, checkEvent). */
const checkEvent = (e) => {
  if (!e.title.trim()) fail('Give the event a title.');
  if (!(e.endsAt > e.startsAt)) fail('The end time has to be after the start time.');
  if (e.endsAt < now()) fail('That time has already passed.');
};
const orgOf = (oid) => db.orgs.find((o) => o._id === oid) || fail('That school account no longer exists.');
const classOf = (cid) => { for (const o of db.orgs) for (const c of o.classes) if (c._id === cid) return { o, c }; return fail('That class is gone.'); };
const plusOn = (o) => !o.pendingApproval && !o.paused && (o.comped || o.freeUntil > now() || (o.paidUntil > now() && o.paidFrom <= now()));
const PRICE = { small: 29900, large: 75000 };
const ymdNow = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
/** Pay for 12 months from the picked day, or from the end of the year already paid. */
function cover(o, p) {
  const from = o.paidUntil > now() ? o.paidUntil : Date.parse(`${p.startOn}T06:00:00Z`);
  const end = new Date(from); end.setFullYear(end.getFullYear() + 1);
  Object.assign(p, { status: 'paid', at: now(), from, until: end.getTime() });
  Object.assign(o, { paidFrom: o.paidUntil > now() ? o.paidFrom : from, paidUntil: p.until, paidEnded: false, freeEnded: false });
}
const me = () => db.name || db.email;
const roleOn = (o) => o.team.find((m) => m.email === db.email)?.role;

/** A few families ask to join, so there's something to see once codes work. */
function fillClass(c, joined, waiting) {
  const pool = FAMILIES.map(([family, parent, kids]) => ({ family, parent, kids }));
  c.families = pool.slice(0, joined).map((f, i) => ({ familyId: id('fam'), name: f.family, colorIndex: i, face: i === 1 ? { emoji: '🦊' } : null, grownUps: [f.parent], joinedAt: now() - DAY }));
  c.requests = pool.slice(joined, joined + waiting).map((f) => ({ _id: id('req'), family: f.family, askedBy: f.parent, grownUps: [f.parent], kids: f.kids, at: now() }));
}

const api = {
  inviteInfo: ({ invite }) => {
    for (const o of db.orgs) for (const i of o.invites) if (i.token === invite) return { email: i.email, role: i.role, org: o.name, school: o.school, className: null, expiresAt: i.expiresAt, freeMonths: o.freeMonths, freeUntil: o.freeUntil, size: o.size };
    return null;
  },
  sendCode: ({ email }) => { db.sent = email.trim().toLowerCase(); bar(); return null; },
  signUp: (a) => {
    if (![a.org, a.school, a.city, a.name, a.role].every((x) => x.trim())) fail('Please fill in every field marked required.');
    db.pendingSignup = a;
    return api.sendCode(a);
  },
  signIn: ({ email, code }) => {
    if (code.trim() !== CODE) return { ok: false, error: `This is a sample, so no email was sent. Type ${CODE}.` };
    Object.assign(db, { email: email.trim().toLowerCase(), sent: '' });
    const s = db.pendingSignup;
    if (s) {
      const o = makeOrg({ name: s.org.trim(), kind: s.kind, school: s.school.trim(), city: s.city.trim(), website: s.website.trim(), pendingApproval: true, offerThrough: window.whosoutPtaOffer?.through ?? null, contact: { name: s.name, role: s.role, phone: s.phone } });
      o.team.push({ _id: id('mem'), email: db.email, name: s.name.trim(), role: 'owner' });
      addLog(o, s.name, `Signed up ${o.name}`);
      db.orgs.unshift(o);
      db.name = s.name.trim();
      db.pendingSignup = null;
    }
    return { ok: true, token: 'sample' };
  },
  signOut: () => { location.reload(); return null; },
  me: () => ({
    email: db.email, name: db.name, isAdmin: db.admin,
    orgs: db.orgs.filter((o) => db.admin || roleOn(o)).map((o) => ({ _id: o._id, name: o.name, school: o.school, role: db.admin ? 'whosout' : roleOn(o), offerThrough: o.pendingApproval ? o.offerThrough : undefined })),
    hosting: db.admin ? [] : db.orgs.flatMap((o) => o.classes.filter((c) => c.hosts.some((h) => h.email === db.email)).map((c) => ({ circleId: c._id, name: c.name, school: o.school, orgName: o.name }))),
    termsAccepted: db.admin || db.terms, termsVersion: 'sample',
  }),
  acceptTerms: () => { db.terms = true; return null; },
  setMyName: ({ name }) => { db.name = name.trim(); db.orgs.forEach((o) => o.team.forEach((m) => { if (m.email === db.email) m.name = db.name; })); return null; },
  acceptInvite: ({ invite }) => {
    const o = db.orgs.find((x) => x.invites.some((i) => i.token === invite)) || fail('This invite link has expired or was already used. Ask for a new one.');
    const i = o.invites.find((x) => x.token === invite);
    if (i.email !== db.email) fail(`This invite was sent to ${i.email}. Sign in with that address.`);
    o.invites = o.invites.filter((x) => x !== i);
    o.team.push({ _id: id('mem'), email: db.email, name: db.name, role: i.role });
    if (o.freeMonths) { const d = new Date(); d.setMonth(d.getMonth() + o.freeMonths); Object.assign(o, { freeUntil: d.getTime(), freeMonths: null }); }
    addLog(o, me(), `Joined the team as ${i.role}`);
    return { orgId: o._id, name: o.name, host: false };
  },
  list: ({ orgId, circleId }) => orgOf(orgId).events.filter((e) => !circleId || e.circleIds.includes(circleId)).sort((a, b) => a.startsAt - b.startsAt).map((e) => ({ ...e, draft: !!e.draft, imported: !!e.linkId, edited: !!e.edited, canEdit: !circleId || e.circleIds.length < 2 })),
  add: ({ orgId, circleIds, details, ...e }) => {
    const o = orgOf(orgId);
    checkEvent(e);
    o.events.push({ _id: id('ev'), circleIds, ...e, ...details, by: me() });
    addLog(o, me(), `Added the event “${e.title.trim()}” for ${circleIds.map((x) => classOf(x).c.name).join(', ') || 'the whole school'}`);
    return null;
  },
  update: ({ eventId, circleIds, details, ...e }) => { checkEvent(e); for (const o of db.orgs) for (const x of o.events) if (x._id === eventId) { Object.assign(x, e, details, circleIds ? { circleIds } : {}); addLog(o, me(), `Edited the event “${e.title.trim()}”`); } return null; },
  remove: ({ eventId }) => { for (const o of db.orgs) o.events = o.events.filter((x) => x._id !== eventId); return null; },
  // Stands in for schoolEventLinks.ts: any link "finds" the same three sample events.
  links: ({ orgId, circleId }) => orgOf(orgId).links.filter((l) => !circleId || String(l.circleIds) === circleId),
  addLink: ({ orgId, circleIds, url, autoPublish }) => {
    const o = orgOf(orgId);
    if (!/^(https|webcal):\/\/[^/]+\./.test(url)) fail('Use a web link that starts with https://.');
    if (o.links.some((l) => l.url === url && String(l.circleIds) === String(circleIds))) fail('That link is already saved. Use Check now to read it again.');
    const l = { _id: id('link'), url, circleIds, autoPublish, kind: 'Calendar feed', lastCheckedAt: now(), lastFound: 3, lastError: null, addedBy: me() };
    o.links.push(l);
    const at = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); return d.setHours(h, 0, 0, 0); };
    for (const [title, a, b] of [['PTO meeting', at(4, 18), at(4, 19)], ['Spirit day', at(6, 0), at(7, 0)], ['Science night', at(9, 17), at(9, 19)]]) o.events.push({ _id: id('ev'), circleIds, title, note: '', link: '', startsAt: a, endsAt: b, linkId: l._id, draft: !autoPublish, by: me() });
    addLog(o, me(), `Imported events from ${new URL(url).hostname}: 3 new${autoPublish ? '' : ' (drafts)'}`);
    return { ok: true, linkId: l._id, found: 3, added: 3, updated: 0, removed: 0, kind: l.kind };
  },
  checkNow: ({ linkId }) => { for (const o of db.orgs) for (const l of o.links) if (l._id === linkId) l.lastCheckedAt = now(); return { found: 3, added: 0, updated: 0, removed: 0, kind: 'Calendar feed' }; },
  setLink: ({ linkId, autoPublish, circleIds }) => { for (const o of db.orgs) for (const l of o.links) if (l._id === linkId) { if (circleIds) { for (const e of o.events) if (e.linkId === linkId && String(e.circleIds) === String(l.circleIds)) e.circleIds = circleIds; l.circleIds = circleIds; } l.autoPublish = autoPublish; } return null; },
  removeLink: ({ linkId }) => { for (const o of db.orgs) { o.links = o.links.filter((l) => l._id !== linkId); o.events = o.events.filter((e) => e.linkId !== linkId || !e.draft); for (const e of o.events) if (e.linkId === linkId) e.linkId = null; } return null; },
  publish: ({ orgId, circleId, eventId }) => { const d = orgOf(orgId).events.filter((e) => e.draft && (!eventId || e._id === eventId) && (!circleId || String(e.circleIds) === circleId)); for (const e of d) e.draft = false; return d.length; },
  requestIntegration: () => null,
  dashboard: ({ orgId }) => {
    const o = orgOf(orgId);
    const classes = o.classes.map((c) => ({ _id: c._id, name: c.name, kind: c.kind, code: c.code, families: c.families.length, familyList: db.admin ? c.families : null, pending: c.requests.length, closesAt: c.closesAt || null, hosts: c.hosts, hostInvites: c.hostInvites }));
    return {
      me: { email: db.email, role: db.admin ? 'whosout' : roleOn(o) },
      org: { _id: o._id, name: o.name, kind: o.kind, school: o.school, city: o.city, website: o.website, pendingApproval: o.pendingApproval, offerThrough: o.offerThrough, paused: o.paused, freeMonths: o.freeMonths, freeUntil: o.freeUntil, freeEnded: o.freeEnded, comped: o.comped, size: o.size, paidFrom: o.paidFrom, paidUntil: o.paidUntil, paidEnded: o.paidEnded, plusOn: plusOn(o) },
      totals: { families: new Set(o.classes.flatMap((c) => c.families.map((f) => f.name))).size, classes: classes.length, pending: classes.reduce((t, c) => t + c.pending, 0), withoutHost: classes.filter((c) => !c.hosts.length).length },
      classes, team: o.team, invites: o.invites, log: o.log,
    };
  },
  billing: ({ orgId }) => {
    const o = orgOf(orgId);
    return {
      prices: [{ size: 'small', label: 'Under 300 families', amountCents: PRICE.small, online: true }, { size: 'large', label: '300 families or more', amountCents: PRICE.large, online: true }],
      nextStart: o.paidUntil ? ymdNow(o.paidUntil) : null, renewOpensAt: o.paidUntil ? o.paidUntil - 120 * DAY : null,
      payments: o.payments,
    };
  },
  // The real one opens Stripe's page. Here the payment just goes through.
  startCheckout: ({ orgId, size, startOn }) => {
    const o = orgOf(orgId);
    const p = { _id: id('pay'), at: now(), size, amountCents: PRICE[size], startOn, status: 'paid', from: null, until: null, receiptUrl: null, by: me(), note: null };
    o.payments = [p, ...o.payments.filter((x) => x.status !== 'requested')];
    cover(o, p);
    addLog(o, me(), `Paid $${PRICE[size] / 100} for a school year`);
    return { url: '' };
  },
  refresh: () => null,
  requestInvoice: ({ orgId, size, startOn, note }) => {
    const o = orgOf(orgId);
    o.payments = [{ _id: id('pay'), at: now(), size, amountCents: PRICE[size], startOn, status: 'requested', from: null, until: null, receiptUrl: null, by: me(), note: note || null }, ...o.payments.filter((x) => x.status !== 'requested')];
    addLog(o, me(), `Asked for an invoice: $${PRICE[size] / 100}`);
    return null;
  },
  updateOrg: ({ orgId, name, school, city, website }) => { const o = orgOf(orgId); Object.assign(o, { name, school, city, website }); addLog(o, me(), 'Updated the account details'); return null; },
  addClasses: ({ orgId, names, kind }) => {
    const o = orgOf(orgId);
    if (!names.length) fail('Add at least one class name.');
    for (const x of names) {
      if (o.classes.some((c) => !c.closesAt && c.name.toLowerCase() === x.toLowerCase())) fail(`There’s already a class called ${x}.`);
      o.classes.push({ _id: id('cls'), name: x, kind, code: newCode(), families: [], requests: [], hosts: [], hostInvites: [] });
    }
    addLog(o, me(), names.length === 1 ? `Added ${names[0]}` : `Added ${names.length} classes: ${names.join(', ')}`);
    return [];
  },
  renameClass: ({ circleId, name }) => { const { o, c } = classOf(circleId); addLog(o, me(), `Renamed ${c.name} to ${name}`); c.name = name.trim(); return null; },
  newClassCode: ({ circleId }) => { const { o, c } = classOf(circleId); c.code = newCode(); addLog(o, me(), `Made a new code for ${c.name} (the old one stopped working)`); return c.code; },
  closeClasses: ({ orgId, circleIds, on }) => {
    const o = orgOf(orgId);
    if (on && Date.parse(on) < now() + 13 * DAY) fail('Pick a date at least two weeks away, so families get a heads-up first.');
    o.classes.filter((c) => circleIds.includes(c._id)).forEach((c) => { c.closesAt = on ? Date.parse(`${on}T06:00:00Z`) + DAY : null; });
    addLog(o, me(), on ? 'Set the last day for this year’s classes' : 'Kept a class open');
    return null;
  },
  removeClass: ({ circleId }) => { const { o, c } = classOf(circleId); o.events = o.events.filter((e) => String(e.circleIds) !== circleId); o.links = o.links.filter((l) => String(l.circleIds) !== circleId); [...o.events, ...o.links].forEach((e) => { e.circleIds = e.circleIds.filter((x) => x !== circleId); }); o.classes = o.classes.filter((x) => x !== c); addLog(o, me(), `Removed ${c.name}`); return null; },
  inviteHost: ({ circleId, email }) => { const { o, c } = classOf(circleId); c.hostInvites.push({ _id: id('inv'), email: email.trim().toLowerCase(), expiresAt: now() + 7 * DAY }); addLog(o, me(), `Invited ${email} to be a room parent for ${c.name}`); return null; },
  inviteMember: ({ orgId, email, role }) => { const o = orgOf(orgId); o.invites.push({ _id: id('inv'), token: id('tok'), email: email.trim().toLowerCase(), role, invitedBy: me(), expiresAt: now() + 7 * DAY }); addLog(o, me(), `Invited ${email} as ${role}`); return null; },
  resendInvite: () => null,
  cancelInvite: ({ inviteId }) => { for (const o of db.orgs) { o.invites = o.invites.filter((i) => i._id !== inviteId); o.classes.forEach((c) => { c.hostInvites = c.hostInvites.filter((i) => i._id !== inviteId); }); } return null; },
  removeHost: ({ hostId }) => { for (const o of db.orgs) o.classes.forEach((c) => { c.hosts = c.hosts.filter((h) => h._id !== hostId); }); return null; },
  setRole: ({ memberId, role }) => {
    for (const o of db.orgs) { const x = o.team.find((t) => t._id === memberId); if (x) { if (x.role === 'owner' && role !== 'owner' && o.team.filter((t) => t.role === 'owner').length === 1) fail('There has to be an owner. Make someone else an owner first.'); x.role = role; } }
    return null;
  },
  removeMember: ({ memberId }) => {
    for (const o of db.orgs) { const x = o.team.find((t) => t._id === memberId); if (x) { if (x.role === 'owner' && o.team.filter((t) => t.role === 'owner').length === 1) fail('There has to be an owner. Make someone else an owner first.'); o.team = o.team.filter((t) => t !== x); } }
    return null;
  },
  hostView: ({ circleId }) => {
    const { o, c } = classOf(circleId);
    return { circle: { _id: c._id, name: c.name, code: c.code, kind: c.kind }, org: { _id: o._id, name: o.name, school: o.school, open: !o.pendingApproval && !o.paused && !o.freeEnded && !o.paidEnded, closed: o.paused || o.freeEnded || o.paidEnded }, families: c.families, requests: c.requests, hosts: c.hosts.map((h) => ({ ...h, isMe: h.email === db.email })) };
  },
  approve: ({ requestId }) => { for (const o of db.orgs) for (const c of o.classes) { const r = c.requests.find((x) => x._id === requestId); if (r) { c.requests = c.requests.filter((x) => x !== r); c.families.push({ familyId: id('fam'), name: r.family, colorIndex: n % 8, face: null, grownUps: r.grownUps, joinedAt: now() }); addLog(o, me(), `Let a family into ${c.name}`); } } return null; },
  decline: ({ requestId }) => { for (const o of db.orgs) for (const c of o.classes) c.requests = c.requests.filter((x) => x._id !== requestId); return null; },
  removeFamily: ({ circleId, familyId }) => { const { c } = classOf(circleId); c.families = c.families.filter((f) => f.familyId !== familyId); return null; },
};

// ---------- The bar on top: what this is, and shortcuts past the parts that need other people ----------
const mine = () => db.orgs.find((o) => roleOn(o));
const steps = {
  over: ['Start over', () => location.reload()],
  verify: ['Skip ahead: get verified', () => {
    const o = mine();
    o.pendingApproval = false;
    addLog(o, 'Whosout', 'Verified the account: class codes work now');
    return show({ t: 'org', id: o._id }, 'overview');
  }],
  host: ['See it as a room parent', () => {
    const o = mine();
    if (!o.classes.length) api.addClasses({ orgId: o._id, names: ['Ms. Lee’s 2nd grade', 'Mr. Kim’s Kindergarten'], kind: 'class' });
    const c = o.classes[0];
    if (!c.hosts.some((h) => h.email === db.email)) c.hosts.push({ _id: id('host'), email: db.email, name: db.name });
    if (!c.families.length && !c.requests.length) fillClass(c, 3, 2);
    return show({ t: 'host', id: c._id }, null);
  }],
  team: ['Back to the PTA’s view', () => show({ t: 'org', id: mine()._id }, 'overview')],
};
function show(view, tab) {
  Object.assign(D.portal.S, { view, tab });
  return D.portal.load();
}
function available() {
  const o = db.email && !db.admin && db.terms && mine();
  if (!o) return (db.email && !db.admin) || db.pendingSignup ? ['over'] : [];
  const hosting = D.portal.S.view?.t === 'host';
  return [...(o.pendingApproval ? ['verify'] : hosting ? ['team'] : ['host']), 'over'];
}
const el = document.createElement('div');
el.className = 'demo';
el.setAttribute('role', 'note');
function bar() {
  const say = db.sent ? `<b>Sample.</b> No email was sent. Your code is <b>${CODE}</b>.` : '<b>Sample.</b> Try the real pages with a pretend school. Nothing you type is saved or sent.';
  // Signing in comes after signing up, so the sample shows that box once a code is on its way (or for an invite).
  document.body.classList.toggle('coded', !!db.sent || !!D.portal?.S.invite);
  el.innerHTML = `${say} ${available().concat(D.extra ? D.extra() : []).map((k) => `<button type="button" class="btn sm ghost" style="margin:2px 4px" data-demo="${k}">${steps[k][0]}</button>`).join('')}`;
}
el.addEventListener('click', async (e) => {
  const k = e.target.closest('[data-demo]')?.dataset.demo;
  if (k) { await steps[k][1](); bar(); }
});
document.body.classList.add('sample');
document.body.prepend(el);

Object.assign(D, {
  db, api, steps, bar, id, makeOrg, orgOf, addLog, show, fillClass, cover, plusOn,
  async call(path, args) {
    const f = path === 'schoolEventLinks:list' ? api.links : api[path.split(':').pop()];
    if (!f) fail('That isn’t part of the sample.');
    const out = structuredClone(f(args));
    setTimeout(bar, 0);
    return out;
  },
});
bar();

// Fill in the signup form so it takes a few taps, and say so.
const fill = { s_org: 'Lincoln Elementary PTA', s_kind: 'pta', s_school: 'Lincoln Elementary', s_city: 'Memphis, TN', s_web: 'lincolnpta.example', s_name: 'Pat Rivera', s_role: 'PTA president', s_email: 'pat@lincolnpta.example', s_phone: '901-555-0100' };
for (const [k, v] of Object.entries(fill)) document.getElementById(k).value = v;
document.title = 'Sample: Whosout for schools';
})();
