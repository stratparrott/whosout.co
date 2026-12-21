/*
 * Whosout pop-ups for the business and school portals: a branded card in
 * place of the browser's "whosout.co says" box. Same voice as the app:
 * a title that names who and what, one or two short lines, buttons that say
 * the verb, red only when something is lost.
 *
 *   await woConfirm({ title, body, ok: 'Remove', cancel: 'Keep them', tone: 'danger' })  -> true/false
 *   await woAsk({ title, body, ok: 'Rename', placeholder, value, tone: 'primary' })        -> text or null
 */
(() => {
  const css = `
.wo-pop{border:0;padding:0;background:transparent;max-width:min(440px,calc(100vw - 32px));width:100%;overflow:visible;color:var(--ink,#3A2E28)}
.wo-pop::backdrop{background:rgba(31,42,36,.45)}
.wo-pop form{position:relative;margin:0;background:var(--card,#FFFDF7);border:2px solid var(--line,#e3dccb);border-radius:22px;padding:24px 22px 18px;box-shadow:0 14px 40px rgba(0,0,0,.18);font:600 16px/1.45 Nunito,system-ui,sans-serif}
.wo-pop.h form{margin-top:38px;padding-top:36px}
.wo-pop img{position:absolute;top:-42px;left:18px;width:62px;height:auto}
.wo-pop h2{font:400 22px/1.15 "Patua One",Georgia,serif;margin:0 0 6px;text-wrap:balance}
.wo-pop p{margin:0;color:var(--soft,#6b5d55);text-wrap:pretty}
.wo-pop input{display:block;margin-top:14px;font:600 16px Nunito,sans-serif;color:var(--ink,#3A2E28);background:var(--field,#fff);border:2px solid var(--line,#e3dccb);border-radius:12px;padding:9px 11px;width:100%;min-height:44px;box-sizing:border-box}
.wo-pop .bt{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:18px}
.wo-pop button{font:800 15px Nunito,sans-serif;min-height:44px;padding:0 18px;border-radius:30px;border:2px solid #3A2E28;background:#2F6E55;color:#fff;cursor:pointer}
.wo-pop button.danger{background:var(--em,#EB684A);border-color:var(--em,#EB684A)}
.wo-pop button.ghost{background:var(--card,#FFFDF7);color:var(--ink,#3A2E28);border-color:var(--line,#e3dccb)}
.wo-pop button:focus-visible,.wo-pop input:focus-visible{outline:3px solid #FFC640;outline-offset:2px}`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const el = (tag, props = {}, kids = []) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };

  // One pop-up at a time; later ones wait their turn.
  let chain = Promise.resolve();
  const show = (o) => {
    const run = () =>
      new Promise((resolve) => {
        const d = el('dialog', { className: 'wo-pop' + (o.hoo ? ' h' : '') });
        const input = o.field ? el('input', { type: 'text', value: o.value || '', placeholder: o.placeholder || '', ariaLabel: o.title }) : null;
        const cancel = el('button', { type: 'button', className: 'ghost', textContent: o.cancel || 'Cancel' });
        const ok = el('button', { type: 'submit', className: o.tone === 'danger' ? 'danger' : '', textContent: o.ok });
        const form = el('form', {}, [
          ...(o.hoo ? [el('img', { src: '/assets/hoo-wave.svg', alt: '' })] : []),
          el('h2', { textContent: o.title }),
          ...(o.body ? [el('p', { textContent: o.body })] : []),
          ...(input ? [input] : []),
          el('div', { className: 'bt' }, [cancel, ok]),
        ]);
        d.append(form);
        document.body.appendChild(d);
        let done = false;
        const finish = (v) => {
          if (done) return;
          done = true;
          d.close();
          d.remove();
          resolve(v);
        };
        form.addEventListener('submit', (e) => { e.preventDefault(); finish(input ? input.value : true); });
        cancel.addEventListener('click', () => finish(input ? null : false));
        d.addEventListener('cancel', (e) => { e.preventDefault(); finish(input ? null : false); });
        d.showModal();
        (input || cancel).focus();
      });
    const p = chain.then(run);
    chain = p.catch(() => {});
    return p;
  };

  window.woConfirm = (o) => show({ tone: 'danger', ...o });
  window.woAsk = (o) => show({ tone: 'primary', ...o, field: true });
})();
