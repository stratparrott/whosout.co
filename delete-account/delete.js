/* whosout.co/delete-account: email, emailed code, what goes, type DELETE
   (convex/accountDeletion.ts in whosout_app). #keep=<token> is the emailed
   "Keep my account" link. */
(() => {
'use strict';
const CONVEX = window.WHOSOUT_CONVEX_URL || 'https://expert-donkey-696.convex.cloud';
const $ = (id) => document.getElementById(id);
const TROUBLE = 'Something went wrong. Please try again, or email support@whosout.co.';
const steps = ['fEmail', 'fCode', 'fConfirm', 'fKeep', 'done'];
let email = '', code = '', accounts = [];

async function call(path, args) {
  const res = await fetch(`${CONVEX}/api/mutation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: `accountDeletion:${path}`, args, format: 'json' }),
  });
  const body = await res.json();
  if (body.status !== 'success') throw new Error(TROUBLE);
  return body.value;
}
const say = (text) => { $('msg').textContent = text; };
function show(id, focus) {
  for (const s of steps) $(s).hidden = s !== id;
  say('');
  if (focus) $(focus).focus();
}
/** Text goes in as text, never as HTML: names are typed by people. */
function el(tag, ...kids) { const e = document.createElement(tag); e.append(...kids); return e; }
function finish(title, ...lines) {
  $('done').replaceChildren(el('h2', title), ...lines.map((l) => el('p', l)));
  show('done', 'done');
}
const dayOf = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' });

/** Run a step once at a time, and show what went wrong under it. */
function on(id, run) {
  $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $(id).querySelector('.btn');
    if (btn.disabled) return;
    btn.disabled = true;
    say('');
    try { await run(); } catch { say(TROUBLE); } finally { btn.disabled = false; }
  });
}

on('fEmail', async () => {
  email = $('email').value.trim();
  const r = await call('requestCode', { email });
  if (!r.ok) return say(r.error);
  $('sentTo').textContent = `If ${email} is on a Whosout account, a code is on its way. It works for 30 minutes.`;
  $('code').value = '';
  show('fCode', 'code');
});
$('again').addEventListener('click', () => show('fEmail', 'email'));

on('fCode', async () => {
  code = $('code').value.trim();
  const r = await call('openWithCode', { email, code });
  if (!r.ok) return say(r.error);
  if (!r.accounts.length) return say('No account uses this email anymore.');
  accounts = r.accounts;
  const pick = $('accounts');
  pick.hidden = accounts.length < 2;
  pick.replaceChildren(el('legend', 'Which account?'), ...accounts.map((a, i) => {
    const radio = el('input');
    Object.assign(radio, { type: 'radio', name: 'account', value: String(i), checked: i === 0 });
    return el('label', radio, nameOf(a));
  }));
  $('typed').value = '';
  show('fConfirm');
  describe();
  (pick.hidden ? ($('typing').hidden ? $('goes') : $('typed')) : pick.querySelector('input')).focus();
});
$('accounts').addEventListener('change', () => describe());

const nameOf = (a) => {
  const how = `Sign in with ${a.google ? 'Google' : 'Apple'}`;
  return a.username || (a.families.length ? `${a.families.map((f) => f.name).join(', ')} (${how})` : how);
};
const picked = () => accounts[Number((document.querySelector('input[name=account]:checked') || { value: 0 }).value)];

function describe() {
  const a = picked(), lead = a.families.filter((f) => f.mustHandOff);
  const box = $('goes');
  box.tabIndex = -1;
  $('typing').hidden = !!a.deleteAt || lead.length > 0;
  say('');
  if (a.deleteAt) {
    return box.replaceChildren(el('p', `This account is already set to be deleted on ${dayOf(a.deleteAt)}. To keep it, use the Keep my account button in the email we sent you.`));
  }
  if (lead.length) {
    return box.replaceChildren(
      el('p', `You're the lead of ${lead.map((f) => f.name).join(' and ')}, and other grown-ups are in it. Make one of them the lead first: in the app, open the Family tab.`),
      el('p', 'Can\'t do that? Email support@whosout.co and we\'ll help.'),
    );
  }
  box.replaceChildren(
    el('p', el('b', `We'll delete ${a.username ? `the account ${a.username}` : 'your account'} in 7 days:`)),
    el('ul',
      el('li', 'your sign-in, email and notification settings'),
      ...a.families.map((f) => el('li', f.deleted
        ? `${f.name}, with its kids, Pings and saved places, because you're the last grown-up in it`
        : `your place in ${f.name}, which stays for the other grown-ups`))),
  );
}

on('fConfirm', async () => {
  if ($('typing').hidden) return;
  const typed = $('typed').value.trim();
  if (typed !== 'DELETE') { say('Type DELETE in capital letters to confirm.'); return $('typed').focus(); }
  const r = await call('schedule', { email, code, userId: picked().userId, typed });
  if (!r.ok) return say(r.error);
  finish(`Set for ${dayOf(r.deleteAt)}`,
    'Your account will be deleted that day. You don\'t need to do anything else, and we\'ll email you when it\'s done.',
    'Changed your mind? Use the Keep my account button in the email we just sent you.');
});

const token = (/^#keep=([\w-]{20,200})$/.exec(location.hash) || [])[1];
if (token) history.replaceState(null, '', location.pathname);
on('fKeep', async () => {
  const r = await call('keep', { token });
  if (r.ok) finish('You\'re all set', 'We called off the deletion. Your account stays as it is.');
  else finish('This link doesn\'t work anymore', 'The deletion was already called off, or the account is already deleted. Questions? Email support@whosout.co.');
});

show(token ? 'fKeep' : 'fEmail');
$('tool').hidden = false;
})();
