// Wakes the character on the page. The hands move at once; the large model comes when it is wanted.
import { connectBrowser } from '../../../../packages/engine/browser.js';
import { createPlayer } from '../../../../packages/engine/player.js';

const preview = document.querySelector<HTMLElement>('[data-preview]')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const player = createPlayer(preview.querySelector('.actor')!, { desk: JSON.parse(preview.dataset.desk!) }, { calm });
connectBrowser(player);

const bringToLife = () => { player.load(preview.dataset.model!); };
if ('eager' in preview.dataset) {
  if (document.readyState === 'complete') bringToLife(); else addEventListener('load', bringToLife, { once: true });
} else {
  const once = { once: true, passive: true } as const;
  for (const sign of ['pointerenter', 'pointerdown', 'focusin']) preview.addEventListener(sign, bringToLife, once);
  addEventListener('keydown', (e) => { if (e.key.length === 1) bringToLife(); }, once);
}

// Scrolled away or in another tab, it rests.
let near = true;
const rest = () => { if (near && !document.hidden) player.resume(); else player.pause(); };
new IntersectionObserver(([entry]) => { near = entry.isIntersecting; rest(); }).observe(preview);
document.addEventListener('visibilitychange', rest);
