/* A family's round picture, drawn like the app's Avatar (mobile/src/components/toy.tsx): its picture if it has one,
   else its first letter on its color. Used by /business/portal/ and /schools/portal/. */
window.woFamilyFace = (() => {
'use strict';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// The app stores an emoji as the picture's key (AVATAR_EMOJIS in convex/lib/plus.ts); we draw the brand picture for it.
const PICTURES = { '🦉': 'owl', '🦊': 'fox', '🐻': 'bear', '🐼': 'panda', '🐨': 'koala', '🐯': 'tiger', '🦁': 'lion', '🐸': 'frog', '🐵': 'monkey', '🐶': 'dog', '🐱': 'cat', '🐰': 'bunny', '🦄': 'unicorn', '🐝': 'bee', '🐞': 'ladybug', '🦋': 'butterfly', '🐢': 'turtle', '🐙': 'octopus', '🐳': 'whale', '🦖': 'dino', '🌻': 'sunflower', '🌈': 'rainbow', '⭐': 'star', '🌙': 'moon', '☀️': 'sun', '🍀': 'clover', '🌵': 'cactus', '🍉': 'watermelon', '🍓': 'strawberry', '🍕': 'pizza', '🧁': 'cupcake', '🍦': 'ice-cream', '⚽': 'soccer', '🏀': 'basketball', '⚾': 'baseball', '🎨': 'paints', '🎸': 'guitar', '🚀': 'rocket', '🚲': 'bike', '🏕️': 'tent', '🛝': 'playground', '🪁': 'kite', '🎈': 'balloon', '🧩': 'puzzle', '📚': 'books', '🏡': 'house', '❤️': 'heart-red', '💛': 'heart-yellow', '💚': 'heart-green', '💙': 'heart-blue' };
// [strong, letter, light]: the app's everyday playColors, same order (mobile/src/theme/index.ts). Pine when a page has no color.
const PLAY = [['#B23A26', '#fff', '#F1B9A6'], ['#23588F', '#fff', '#B3D0EA'], ['#2F6E55', '#fff', '#B5D9C1'], ['#7E3A73', '#fff', '#E2B9DA'], ['#87491F', '#fff', '#EBC59B'], ['#F2AE1B', '#1F2A24', '#FFD978'], ['#446E14', '#fff', '#CCE298'], ['#4B4499', '#fff', '#CBC6EE']];
/** f: { name, colorIndex?, face?: { emoji } } */
return (f, size = 40) => {
  const pic = f.face && PICTURES[f.face.emoji];
  const [base, on, light] = PLAY[(f.colorIndex ?? 2) % PLAY.length];
  const d = Math.round(size * 0.75);
  return `<span aria-hidden="true" style="display:inline-flex;flex:none;width:${size}px;height:${size}px;border-radius:50%;background:${pic ? light : base};color:${on};align-items:center;justify-content:center;font:800 ${Math.round(size * 0.45)}px var(--display)">${pic ? `<img src="/assets/pictures/${pic}.svg" alt="" width="${d}" height="${d}">` : esc(f.name.replace(/^The /, '').charAt(0))}</span>`;
};
})();
