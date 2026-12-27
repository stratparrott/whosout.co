/* Step clips play while they're on screen. Anyone can pause them, and they wait for a tap when motion is turned down. */
(() => {
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = new IntersectionObserver((list) => list.forEach(({ target: v, isIntersecting }) => {
  if (!isIntersecting) v.pause(); else if (!calm && !v.dataset.held) v.play().catch(() => {});
}), { threshold: 0.5 });
document.querySelectorAll('.ph').forEach((ph) => {
  const v = ph.querySelector('video'), btn = ph.querySelector('button');
  const show = () => { ph.classList.toggle('off', v.paused); btn.setAttribute('aria-label', (v.paused ? 'Play' : 'Pause') + ' the animation'); };
  btn.onclick = () => { if (v.paused) { delete v.dataset.held; v.play(); } else { v.dataset.held = '1'; v.pause(); } };
  v.onplay = v.onpause = show; show(); seen.observe(v);
});
const share = document.getElementById('share'), say = document.getElementById('say');
if (share) share.onclick = async () => {
  const url = location.origin + location.pathname;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title: document.title, url }).catch(() => {}); return; }
  try { await navigator.clipboard.writeText(url); say.textContent = 'Link copied.'; } catch { say.textContent = url; }
};
})();
