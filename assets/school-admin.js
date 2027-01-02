/* Whosout's own controls for school and PTA accounts: invite one, verify it, set its free time,
   mark it paid, pause or delete it. Used by the super admin panel (/business/portal/, Schools tab) and the
   school portal (/schools/portal/, Whosout: all schools). The server checks every call is from a Whosout
   admin (requireAdmin in mobile/convex/schools.ts). The date, price and plan helpers are the school portal's too. */
window.woSchools = (() => {
'use strict';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
// Free time is set and ends in Central time, so show the same day everywhere.
const freeDay = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const KIND = { pto: 'PTO', pta: 'PTA', school: 'School', booster: 'Booster club', other: 'Parent group' };
const lastDay = (until) => freeDay(until - 12 * 3600000);
/** Where the school stands: paid, free, waiting to start, or not paid. Same order as lib/schoolPlan.ts coverOf. */
function planState(o, now = Date.now()) {
  if (o.paidUntil > now && o.paidFrom <= now) return 'paid';
  if (o.comped || o.freeUntil > now) return 'free';
  if (o.paidUntil > now) return 'upcoming';
  return o.freeEnded || o.paidEnded ? 'ended' : 'unpaid';
}
const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
// Picked dates are Central, like every date the school sees.
const ymd = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ymdLong = (s) => freeDay(Date.parse(`${s}T12:00:00Z`));

/** The free time a school has now, in words; empty for none. */
const freeNow = (o) => (o.comped ? 'free with no end date' : o.freeUntil ? `free until ${freeDay(o.freeUntil)}` : o.freeMonths ? `${plural(o.freeMonths, 'month', 'months')} free from when the owner accepts` : '');
/** Whosout's picker for how long a school is free. o: a school that may have free time already, which stays picked until you change it. */
function freePicker(id, first, { o = null, through = '' } = {}) {
  const now = o && freeNow(o);
  const date = through || (o?.freeUntil ? ymd(o.freeUntil) : '');
  return `<select id="fk_${id}" data-free="${id}" aria-label="Free time" style="flex:1 1 230px">${now ? `<option value="keep">Keep it: ${now}</option>` : ''}<option value="">${first}</option>${[1, 3, 6, 12].map((n) => `<option value="${n}"${id === 'new' && n === 6 ? ' selected' : ''}>Free for ${plural(n, 'month', 'months')}</option>`).join('')}<option value="date"${through ? ' selected' : ''}>Free through a date</option><option value="ever">Free with no end date</option></select><input id="fd_${id}" type="date" value="${date}" class="${through ? '' : 'hide'}" aria-label="Free through" style="flex:0 1 170px">`;
}
const sizePicker = (id, size) => `<select id="${id}"><option value="">Not sure</option><option value="small"${size === 'small' ? ' selected' : ''}>Under 300 ($299)</option><option value="large"${size === 'large' ? ' selected' : ''}>300 or more ($750)</option></select>`;
const donatedBox = (id, on) => `<label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} style="width:22px;flex:none">Count it as donated</label>`;

// ---------- Donated free time (orgGifts in mobile/convex/schema.ts) ----------
const YEAR = 365 * 86400000;
const current = (o, now = Date.now()) => (o.gifts || []).find((g) => !g.from || !g.until || g.until > now);
/** A gift at the normal price, by the day. With no end date it counts a school year at a time. Nothing until it starts. */
function giftCents(o, g, now = Date.now()) {
  if (!g.from) return 0;
  return (o.size === 'large' ? 75000 : 29900) * (g.until ? (g.until - g.from) / YEAR : Math.max(1, Math.ceil((now - g.from) / YEAR)));
}
const dollars = (cents) => '$' + Math.round(cents / 100).toLocaleString('en-US');
function donatedTag(o) {
  const g = current(o);
  if (!g) return '';
  return ` <span class="tag a">${g.from ? `Donated: ${dollars(giftCents(o, g))} value` : 'Donated, counts once it starts'}</span>`;
}
function donatedPanel(orgs) {
  const given = orgs.filter((o) => (o.gifts || []).some((g) => g.from));
  const total = given.reduce((n, o) => n + o.gifts.reduce((k, g) => k + giftCents(o, g), 0), 0);
  const guess = given.filter((o) => !o.size).length;
  const stat = (n, label) => `<div class="stat fixed" style="cursor:default"><b>${n}</b><span>${label}</span></div>`;
  return `<div class="panel"><h2>Donated</h2><p class="sub">Free time you’ve counted as donated, at the normal price for the time given. It stays in the total after the free time ends.${guess ? ` ${plural(guess, 'school has', 'schools have')} no size set, so ${guess === 1 ? 'it counts' : 'they count'} at $299 a year.` : ''}</p>
    <div class="stats three">${stat(dollars(total), 'donated in all')}${stat(given.length, given.length === 1 ? 'school given to' : 'schools given to')}${stat(orgs.filter((o) => current(o)?.from).length, 'donated right now')}</div></div>`;
}
function freeValue(id) {
  const k = $(`fk_${id}`).value;
  if (k === 'keep') return null;
  if (!k) return { none: true };
  if (k === 'ever') return { noEnd: true };
  if (k !== 'date') return { months: Number(k) };
  if (!$(`fd_${id}`).value) throw new Error('Pick the last free day.');
  return { through: $(`fd_${id}`).value };
}

const KIND_OPTIONS = '<option value="pta">PTA</option><option value="pto">PTO</option><option value="school">School (staff)</option><option value="booster">Booster club</option><option value="other">Other parent group</option>';
function freeTag(o) {
  const asked = o.payments.find((p) => p.status === 'requested');
  const wants = asked ? ` <span class="tag y">Wants an invoice: ${money(asked.amountCents)} from ${ymdLong(asked.startOn)}</span>` : '';
  const st = planState(o);
  if (st === 'paid') return `<span class="tag g">Paid through ${lastDay(o.paidUntil)}</span>${wants}`;
  if (st === 'upcoming') return `<span class="tag g">Paid, starts ${freeDay(o.paidFrom)}</span>${wants}`;
  return freeOnlyTag(o) + wants;
}
function freeOnlyTag(o) {
  if (o.comped) return '<span class="tag y">Free, no end date</span>';
  if (o.paidEnded) return '<span class="tag r">School year ended: codes off</span>';
  if (o.freeEnded) return '<span class="tag r">Free time ended: codes off</span>';
  if (o.freeUntil) return `<span class="tag y">Free until ${freeDay(o.freeUntil)}</span>`;
  if (o.freeMonths) return `<span class="tag y">${plural(o.freeMonths, 'month', 'months')} free, starts when the owner accepts</span>`;
  return o.pendingApproval ? '' : '<span class="tag">Not paid: Plus is off</span>';
}
/** For a check, a bank transfer or a price agreed in writing: the money came outside of online checkout. */
function paidForm(o) {
  const asked = o.payments.find((p) => p.status === 'requested');
  const k = o._id;
  return `<details style="margin-top:8px"><summary>Mark an invoice paid</summary>${asked ? `<p class="sub" style="margin:8px 0 0">${esc(asked.by)} asked on ${day(asked.at)}.${asked.note ? ` Note: ${esc(asked.note)}` : ''}</p>` : ''}<div class="row" style="align-items:flex-end;margin-top:4px"><div><label for="ms_${k}">Families at the school</label><select id="ms_${k}" data-size="${k}"><option value="small">Under 300</option><option value="large" ${asked?.size === 'large' ? 'selected' : ''}>300 or more</option></select></div><div><label for="ma_${k}">Amount paid ($)</label><input id="ma_${k}" type="number" min="1" step="0.01" value="${asked ? asked.amountCents / 100 : 299}"></div><div><label for="md_${k}">Start date</label><input id="md_${k}" type="date" value="${asked && asked.startOn >= ymd(Date.now()) ? asked.startOn : ymd(Date.now())}"></div><button class="btn sm" style="flex:none" data-sch="markPaid" data-id="${k}" data-name="${esc(o.name)}">Mark paid</button></div></details>${o.paidUntil ? `<button class="btn sm ghost" style="margin-top:8px" data-sch="endPaid" data-id="${k}" data-name="${esc(o.name)}">End the paid year now</button>` : ''}`;
}
function page(orgs) {
  const rows = orgs.map((o) => {
    const c = o.contact;
    const who = c ? `<small>Signed up by ${esc(c.name)}, ${esc(c.role)}${c.phone ? ` · <a href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a>` : ''}</small>` : '';
    const invited = o.ownerInvites.map((i) => `<small>Invited as owner: ${esc(i.email)} · link ${i.expiresAt < Date.now() ? 'expired' : `works until ${day(i.expiresAt)}`} <button class="btn sm ghost" data-sch="resend" data-id="${i._id}">Resend</button></small>`).join('');
    const k = o._id, now = freeNow(o);
    const fields = `<div class="row" style="margin-top:4px"><div><label for="fz_${k}">Families at the school</label>${sizePicker(`fz_${k}`, o.size)}</div><div style="flex:2 1 260px"><label for="fk_${k}">Free time</label><div class="row">${freePicker(k, o.pendingApproval ? 'No free time' : 'No free time (they pay)', { o, through: o.pendingApproval ? o.offerThrough || '' : '' })}</div></div></div>${donatedBox(`fg_${k}`, now ? !!current(o) : true)}`;
    const go = (act, label) => `<div class="acts" style="margin-top:8px"><button class="btn sm" data-sch="${act}" data-id="${k}" data-name="${esc(o.name)}">${label}</button></div>`;
    const picker = o.pendingApproval ? fields + go('verify', 'Verify') : `<details><summary>${now ? `Free time: ${now}` : 'Give free time'}</summary>${fields}${go('setFree', 'Save')}</details>${paidForm(o)}`;
    return `<div class="item org"><div><b>${esc(o.name)}</b> ${o.pendingApproval ? `<span class="tag y">Needs verifying</span>${o.offerThrough ? ` <span class="tag y">Winter break offer: free through ${ymdLong(o.offerThrough)}</span>` : ''}` : o.paused ? '<span class="tag r">Paused</span>' : '<span class="tag g">Verified</span>'} ${freeTag(o)}${donatedTag(o)}
    <small>${esc(KIND[o.kind])} · ${esc(o.school)}, ${esc(o.city)}${o.website ? ` · ${esc(o.website)}` : ''} · ${plural(o.classes, 'class', 'classes')} · added ${day(o.at)}</small>
    ${who}<small>Owners: ${esc(o.owners.map((x) => `${x.name || ''} <${x.email}>`.trim()).join(', ') || 'none yet')}</small>${invited}</div>
    <div class="acts" style="margin:0"><button class="btn sm ghost" data-sch="open" data-id="${o._id}">Open</button>${o.pendingApproval ? '' : `<button class="btn sm ghost" data-sch="pause" data-id="${o._id}" data-paused="${o.paused ? 0 : 1}">${o.paused ? 'Resume' : 'Pause'}</button>`}<button class="btn sm ghost" data-sch="removeOrg" data-id="${o._id}" data-name="${esc(o.name)}">Delete</button></div>
    <div style="flex:1 1 100%">${picker}</div></div>`;
  }).join('');
  return `${donatedPanel(orgs)}<div class="panel"><h2>Invite a school or PTA</h2><p class="sub">We set up the account, already verified, and email the owner an invite. Free months start when they accept. Families in its circles get Plus while it’s free or paid. Nothing is charged when free time ends: class codes stop taking new families and Plus turns off until it pays or you change it here.</p>
    <form id="fsa"><div class="row"><div><label for="ao">Group name</label><input id="ao" maxlength="60" required placeholder="Lincoln Elementary PTA"></div><div><label for="ak">Type</label><select id="ak">${KIND_OPTIONS}</select></div></div>
    <div class="row"><div><label for="as">School</label><input id="as" maxlength="60" required placeholder="Lincoln Elementary"></div><div><label for="ac">City</label><input id="ac" maxlength="60" required placeholder="Memphis, TN"></div></div>
    <div class="row"><div><label for="ae">Owner’s email</label><input id="ae" type="email" maxlength="200" required placeholder="president@lincolnpta.org"></div><div><label for="aw">Website (optional)</label><input id="aw" maxlength="120"></div></div>
    <div class="row"><div><label for="az">Families at the school</label>${sizePicker('az')}</div><div><label for="fk_new">Free time</label><div class="row">${freePicker('new', 'No free time')}</div></div></div>${donatedBox('ag', true)}<p class="sub" style="margin:8px 0 0">The invite shows them the normal price next to the $0 they pay.</p>
    <div class="acts"><button class="btn">Add and send the invite</button></div></form></div>
  <div class="panel"><h2>Schools and PTAs</h2><p class="sub">Check each new signup is really them (school email domain, the PTA’s page, or a call) before verifying. Their class codes don’t work until you do.</p><div class="list">${rows || '<p class="sub">No schools yet.</p>'}</div></div>`;
}

/** The buttons and the form on the page above. m: a schools.ts mutation; changed: after an account is added or deleted; open: see one as its team does. */
function wire({ m, act, flash, refresh, changed = async () => {}, open }) {
  /** The free time picked: null to keep what it has, false when a date is missing (and says so). */
  const picked = (id) => { try { return freeValue(id); } catch (x) { flash(x.message); return false; } };
  const extras = (id, free) => ({ donated: !free?.none && $(`fg_${id}`).checked, ...($(`fz_${id}`).value ? { size: $(`fz_${id}`).value } : {}) });
  const A = {
    open: (b, id) => open(id),
    resend: (b, id) => act(() => m('resendInvite', { inviteId: id }), 'Sent a new link. The old one no longer works.'),
    verify: async (b, id) => {
      const free = picked(id);
      if (!free) return;
      if (await woConfirm({ title: `Verify ${b.dataset.name}?`, body: `Its class codes start working${free.none ? ', it can pay for its school year' : ', its families get Plus free'} and we email the owners.`, ok: 'Verify', cancel: 'Not yet', tone: 'primary' })) act(() => m('verifyOrg', { orgId: id, free, ...extras(id, free) }), 'Verified.');
    },
    setFree: async (b, id) => {
      const free = picked(id), name = b.dataset.name;
      if (free === false) return;
      // Same free time: only the donated mark and the size can have changed, so there's nothing to warn about.
      if (!free) { act(() => m('setDonated', { orgId: id, ...extras(id) }), `Saved. The free time for ${name} didn’t change.`); return; }
      const ask = free.none
        ? { title: `No free time for ${name}?`, body: 'Plus turns off for its families unless it has paid. Its class codes keep working.', ok: 'Save' }
        : { title: `Give ${name} this free time?`, body: free.noEnd ? 'It starts now. Its class codes work and its families have Plus, with no end date.' : 'It counts from today and replaces any free time they have. Its families have Plus until then. We email the owners the new date.', ok: 'Save' };
      if (await woConfirm({ ...ask, cancel: 'Not now', tone: 'primary' })) act(() => m('setFree', { orgId: id, free, ...extras(id, free) }), free.none ? `Saved. ${name} has no free time now.` : `Saved. ${name} is free now.`);
    },
    removeOrg: async (b, id) => (await woConfirm({ title: `Delete ${b.dataset.name}?`, body: 'The account, its classes and its invites go away. This can’t be undone. Accounts with families in them can’t be deleted.', ok: 'Delete', cancel: 'Keep it' })) && act(async () => { await m('removeOrg', { orgId: id }); await changed(); }, 'Deleted.'),
    markPaid: async (b, id) => { const cents = Math.round(Number($(`ma_${id}`).value) * 100); const startOn = $(`md_${id}`).value; const size = $(`ms_${id}`).value; if (await woConfirm({ title: `Mark ${b.dataset.name} paid?`, body: `${money(cents)} for 12 months. Its families get Plus from the start date, and we email the owners. If it’s already paid up, this adds the next year.`, ok: 'Mark paid', cancel: 'Not yet', tone: 'primary' })) act(() => m('schoolBilling:markPaid', { orgId: id, size, startOn, amountCents: cents }), 'Marked paid.'); },
    endPaid: async (b, id) => (await woConfirm({ title: `End the paid year for ${b.dataset.name}?`, body: 'Plus turns off for its families and class codes stop. This doesn’t refund anything: do that in Stripe.', ok: 'End it now', cancel: 'Keep it' })) && act(() => m('schoolBilling:endPaid', { orgId: id }), 'Ended.'),
    pause: (b, id) => act(() => m('setOrgPaused', { orgId: id, paused: b.dataset.paused === '1' })),
  };
  return {
    click(b) {
      const f = A[b.dataset.sch];
      if (f) f(b, b.dataset.id);
      return !!f;
    },
    change(t) {
      if (t.dataset.size) $(`ma_${t.dataset.size}`).value = t.value === 'large' ? 750 : 299;
      else if (t.dataset.free) $(`fd_${t.dataset.free}`).classList.toggle('hide', t.value !== 'date');
      else return false;
      return true;
    },
    submit(f) {
      if (f.id !== 'fsa') return false;
      add(f);
      return true;
    },
  };
  async function add(f) {
    const btn = f.querySelector('button');
    // On an error keep what was typed: only redraw once it worked.
    btn.disabled = true;
    try { const args = { org: $('ao').value, kind: $('ak').value, school: $('as').value, city: $('ac').value, website: $('aw').value, ownerEmail: $('ae').value, ...($('az').value ? { size: $('az').value } : {}), free: freeValue('new'), donated: !!$('fk_new').value && $('ag').checked }; await m('createOrg', args); await changed(); await refresh(); flash(`Added ${args.org.trim()}. The invite is on its way to ${args.ownerEmail.trim()}.`, true); }
    catch (x) { btn.disabled = false; let n = $('faErr'); if (!n) { n = document.createElement('div'); n.id = 'faErr'; n.className = 'note err'; n.setAttribute('role', 'alert'); f.append(n); } n.textContent = x.message; }
  }
}

return { esc, day, freeDay, plural, KIND, lastDay, planState, money, ymd, ymdLong, page, wire };
})();
