/* What families want to know before going: cost, ages, where, and the ticks the app's Events tab
   filters on. The business and school portals share these fields (eventDetails in the app's
   mobile/convex/schema.ts). */
window.woEvent = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const $ = (id) => document.getElementById(id);
  const tick = (id, on, text) => `<label style="display:flex;gap:8px;align-items:center;font-weight:700;margin:0"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${text}</label>`;
  return {
    /** e: the event being edited, or null. where: the label and example for the place field. */
    fields: (e, where) => `<div class="row"><div><label for="ev_cost">Cost (optional)</label><input id="ev_cost" maxlength="24" placeholder="$8 a kid" value="${esc(e?.cost)}" ${e?.free ? 'disabled' : ''}></div><div><label for="ev_ages">Ages (optional)</label><input id="ev_ages" maxlength="24" placeholder="Ages 3 to 5" value="${esc(e?.ages)}"></div></div>
    <label for="ev_where">${where.label}</label><input id="ev_where" maxlength="60" placeholder="${esc(where.example)}" value="${esc(e?.where)}" ${where.list ? 'list="ev_places"' : ''}>${where.list ? `<datalist id="ev_places">${where.list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}
    <div style="display:flex;flex-wrap:wrap;gap:10px 22px;margin-top:14px">${tick('ev_free', e?.free, 'It’s free')}${tick('ev_little', e?.little, 'Good for under 5')}${tick('ev_outside', e?.outside, 'It’s outside')}</div>
    <p class="sub" style="margin:6px 0 0">Families can filter the Events tab by free, under 5 and outside.</p>`,
    read: () => ({
      cost: $('ev_cost').value, ages: $('ev_ages').value, where: $('ev_where').value,
      free: $('ev_free').checked, little: $('ev_little').checked, outside: $('ev_outside').checked,
    }),
    /** "Free · Ages 3 to 5 · Shelter 3" for a list, already escaped. */
    line: (e) => [e.free ? 'Free' : e.cost, e.ages, e.where].filter(Boolean).map(esc).join(' · '),
  };
})();
// A free event has no price to type.
document.addEventListener('change', (e) => {
  if (e.target.id === 'ev_free') document.getElementById('ev_cost').disabled = e.target.checked;
});
