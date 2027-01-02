/* Two-factor sign-in for Whosout admins (mobile/convex/adminSecondFactor.ts in whosout_app), for both portals.
   Businesses, schools and room parents never see any of this.

     woTwoFactor.gate(me, api)       draws the second step into #tfa: a code, or setting up an app
     woTwoFactor.panel(box, api)     draws the Sign-in security tab into box

   api: { q, m } call the backend with the signed-in token; done() runs once they're through. The app's key is
   drawn as a QR code here in the browser (assets/qrcode.js) and is never sent anywhere else. */
(() => {
'use strict';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const style = document.createElement('style');
style.textContent = `
.tf-qr{background:#fff;border-radius:12px;padding:16px;width:212px;margin:14px 0}
.tf-qr svg{display:block;width:180px;height:180px}
.tf-key{font:700 15px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-wrap:anywhere;user-select:all}
.tf-codes{list-style:none;margin:14px 0 0;padding:14px;border-radius:12px;background:var(--bg);display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 16px;font:700 16px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}
.tf-check{display:flex;gap:10px;align-items:flex-start;margin-top:16px}.tf-check input{margin-top:0;flex:none}
.tf p{text-wrap:pretty}.tf summary{cursor:pointer;font-weight:700;font-size:14.5px}.tf details{margin-top:14px;font-size:14.5px}.tf details p{margin:6px 0 0}`;
document.head.append(style);

const codeField = (id, label, backup) => `<label for="${id}">${label}</label><input id="${id}" name="code" ${backup ? 'autocapitalize="characters" placeholder="ABCDE-23456" maxlength="14"' : 'inputmode="numeric" placeholder="6 digits" maxlength="7"'} autocomplete="${backup ? 'off' : 'one-time-code'}" spellcheck="false" required>`;
const errBox = '<div data-err role="alert"></div>';
const showErr = (box, text) => { const e = box.querySelector('[data-err]'); if (e) e.innerHTML = text ? `<div class="note err">${esc(text)}</div>` : ''; };

function qrSvg(uri) {
  const qr = qrcode(0, 'M');
  qr.addData(uri);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: 'QR code for your authenticator app' });
}

/** Run a form's submit; a wrong code shows under the field and clears it. */
function onSubmit(box, run) {
  const f = box.querySelector('form');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation(); // the portals handle every other form
    const btn = f.querySelector('button:not([type=button])'), input = f.querySelector('[name=code]');
    btn.disabled = true;
    showErr(box, '');
    try {
      const r = await run(input ? input.value : '');
      if (r && r.ok === false) { showErr(box, r.error); input.value = ''; input.focus(); }
    } catch (x) { showErr(box, x.message); } finally { btn.disabled = false; }
  });
}

/** Scan the picture, then type the first code. */
function drawSetup(box, s, api, title, next) {
  box.innerHTML = `<h2>${title}</h2>
    <p class="sub">Open an authenticator app on your phone, like Google Authenticator, 1Password or Apple’s Passwords app. Add a new account and scan this:</p>
    <div class="tf-qr">${qrSvg(s.uri)}</div>
    <details><summary>Can’t scan it?</summary><p>On your phone now? <a href="${esc(s.uri)}">Open it in your authenticator app</a>. Or type this key in the app:</p><p class="tf-key">${esc(s.secret.match(/.{4}/g).join(' '))}</p></details>
    <form>${codeField('tfc', 'Code the app shows')}${errBox}<div class="acts"><button class="btn">Turn on</button></div></form>`;
  onSubmit(box, async (code) => {
    const r = await api.m('adminSecondFactor:confirmSetup', { code });
    if (!r.ok) return r;
    drawCodes(box, r.backupCodes, next);
  });
  box.querySelector('#tfc').focus({ preventScroll: true });
}

/** The backup codes, shown this once. */
function drawCodes(box, codes, next) {
  const text = `Whosout admin backup codes\nEach works once, in place of a code from your authenticator app.\n\n${codes.join('\n')}\n`;
  box.innerHTML = `<h2>Save your backup codes</h2>
    <p class="sub">If you lose your phone, one of these gets you in. Each works once. Keep them in a password manager or on paper, not only on your phone. We can’t show them again.</p>
    <ul class="tf-codes">${codes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
    <div class="acts"><button class="btn ghost" type="button" data-tf="copy">Copy</button><button class="btn ghost" type="button" data-tf="save">Download</button></div>
    <form><label class="tf-check"><input type="checkbox" required>I’ve saved these somewhere safe</label>${errBox}<div class="acts"><button class="btn">Done</button></div></form>`;
  box.querySelector('[data-tf=copy]').onclick = async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { showErr(box, 'Your browser didn’t allow copying. Select the codes and copy them, or use Download.'); }
  };
  box.querySelector('[data-tf=save]').onclick = () => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: 'whosout-admin-backup-codes.txt' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  onSubmit(box, () => next());
  box.querySelector('h2').scrollIntoView({ block: 'nearest' });
}

let drawn = ''; // what the gate shows now, so a redraw of the page doesn't wipe a half-typed code or the backup codes
function gate(me, api) {
  const wrap = document.getElementById('tfa');
  const want = me && me.secondFactor ? `${me.email} ${me.secondFactor}` : '';
  wrap.classList.toggle('hide', !want);
  if (want === drawn) return;
  drawn = want;
  wrap.innerHTML = want ? '<div class="panel tf"></div>' : '';
  if (!want) return;
  const box = wrap.firstChild;
  const through = async () => { await api.done(); };
  if (me.secondFactor === 'code') return askCode(box, api, false, through);
  box.innerHTML = `<h2>Protect this login</h2><p class="sub">Super admin now needs a second step: a 6-digit code from an authenticator app on your phone. It takes about two minutes, and you’ll need the phone with you.</p><form>${errBox}<div class="acts"><button class="btn">Set it up</button></div></form>`;
  onSubmit(box, async () => {
    const s = await api.m('adminSecondFactor:startSetup');
    if (!s.ok) return showErr(box, s.error);
    drawSetup(box, s, api, 'Scan this with your phone', through);
  });
}

function askCode(box, api, backup, through) {
  box.innerHTML = `<h2>${backup ? 'Use a backup code' : 'One more step'}</h2>
    <p class="sub">${backup ? 'Type one of the codes you saved when you set this up. It works once.' : 'Type the code your authenticator app shows for Whosout Admin.'}</p>
    <form>${codeField('tfc', backup ? 'Backup code' : 'Code from your app', backup)}${errBox}<div class="acts"><button class="btn">Sign in</button><button class="btn ghost" type="button" data-tf="swap">${backup ? 'Use my app instead' : 'Use a backup code'}</button></div></form>
    ${backup ? '<details><summary>No phone and no backup codes?</summary><p>In the Convex dashboard, open the production deployment, then Functions, adminSecondFactor, reset. Run it with your admin email. Then sign in here and set up your new phone right away.</p></details>' : ''}`;
  box.querySelector('[data-tf=swap]').onclick = () => askCode(box, api, !backup, through);
  onSubmit(box, async (code) => {
    const r = await api.m('adminSecondFactor:verify', { code });
    if (!r.ok) return r;
    await through();
  });
  box.querySelector('#tfc').focus({ preventScroll: true });
}

/** The Sign-in security tab: new backup codes, and moving to a new phone. Both need a code again. */
async function panel(box, api) {
  box.classList.add('tf');
  let s;
  try { s = await api.q('adminSecondFactor:status'); } catch (x) { box.innerHTML = `<h2>Sign-in security</h2><div class="note err">${esc(x.message)}</div>`; return; }
  const n = s.codesLeft, back = () => panel(box, api);
  box.innerHTML = `<h2>Sign-in security</h2>
    <p class="sub">Two-factor sign-in is on${s.enabledAt ? ` since ${new Date(s.enabledAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : ''}. Super admin needs the emailed code and one from your authenticator app, here and in the schools portal. Each browser stays signed in for 30 days.</p>
    <div class="note ${n > 2 ? 'ok' : ''}">${n === 0 ? 'You have no backup codes left. Make new ones now, in case you lose your phone.' : `You have ${n} backup ${n === 1 ? 'code' : 'codes'} left.${n > 2 ? '' : ' Make new ones soon.'}`}</div>
    <div class="acts"><button class="btn" type="button" data-tf="codes">Make new backup codes</button><button class="btn ghost" type="button" data-tf="move">Move to a new phone</button></div>`;
  const again = (title, sub, go, run) => {
    box.innerHTML = `<h2>${title}</h2><p class="sub">${sub}</p><form>${codeField('tfc', 'Code from your app, or a backup code', true).replace('ABCDE-23456', '6 digits or ABCDE-23456')}${errBox}<div class="acts"><button class="btn">${go}</button><button class="btn ghost" type="button" data-tf="back">Cancel</button></div></form>`;
    box.querySelector('[data-tf=back]').onclick = back;
    onSubmit(box, run);
    box.querySelector('#tfc').focus();
  };
  box.querySelector('[data-tf=codes]').onclick = () => again('Make new backup codes', 'Your old backup codes stop working.', 'Make new codes', async (code) => {
    const r = await api.m('adminSecondFactor:newBackupCodes', { code });
    if (!r.ok) return r;
    drawCodes(box, r.backupCodes, back);
  });
  box.querySelector('[data-tf=move]').onclick = () => again('Move to a new phone', 'Your old phone keeps working until the new one is set up. After that it stops, you get new backup codes, and every other browser is signed out.', 'Continue', async (code) => {
    const r = await api.m('adminSecondFactor:startSetup', { code });
    if (!r.ok) return r;
    drawSetup(box, r, api, 'Scan this with your new phone', back);
  });
}

window.woTwoFactor = { gate, panel };
})();
