// Puts a character together: a picture that is there at once, the desk with the hands in front, and the
// moving model that replaces the picture when somebody asks for it and it has loaded.
import { VIEW, createDesk, deskMarkup } from './desk.js';
import { createLoop } from './loop.js';

const [X, Y, W, H] = VIEW, CANVAS = 1100; // models and pictures are 1100 x 1100
const pct = (n) => `${+(n * 100).toFixed(4)}%`;
const body = `position:absolute;left:${pct(-X / W)};top:${pct(-Y / H)};width:${pct(CANVAS / W)};height:${pct(CANVAS / H)}`;

// Plain text, so the website can put it in the page at build time. It already looks complete.
// srcset and sizes let a page offer the picture in more than one size.
export function buddyMarkup(manifest, picture, { srcset, sizes } = {}) {
  const choice = srcset ? ` srcset="${srcset}" sizes="${sizes}"` : '';
  return `<div data-buddy style="position:relative;overflow:hidden;aspect-ratio:${W}/${H}"><img src="${picture}"${choice} alt="" style="${body};max-width:none">`
    + `<canvas style="${body};visibility:hidden"></canvas><div style="position:absolute;inset:0">${deskMarkup(manifest.desk)}</div></div>`;
}

// The model engine is the largest script of all, so it is only fetched together with a first model.
const importBody = () => import('./body.js');

// root: an element that contains buddyMarkup(). calm: no idle swaying, for reduced motion.
export function createPlayer(root, manifest, { calm = false, loadBody = importBody } = {}) {
  const canvas = root.querySelector('canvas'), picture = root.querySelector('img');
  const desk = createDesk(root.querySelector('svg'), manifest.desk);
  let live = null, loading = null, gone = false;

  const loop = createLoop({
    draw(now) { desk.draw(now); live?.draw(now); },
    delay: (now) => desk.rest(now),
  });
  loop.start();

  async function bringToLife(model) {
    try {
      const { createIkiBody } = await loadBody();
      const made = await createIkiBody(canvas, model, desk, { calm });
      if (gone) { made.destroy(); return false; } // someone else took the stage while this was loading
      live = made;
      desk.sew(live.follow); // from now on the sleeves move with the clothes
      live.draw(performance.now());
      canvas.style.visibility = '';
      picture.style.visibility = 'hidden';
      return true;
    } catch (error) {
      console.warn('The model could not start, so the still picture stays.', error);
      loading = null; // a later try may work
      return false;
    }
  }

  return {
    // model: address of the .iki file. Asking twice loads it once.
    load: (model) => (loading ??= bringToLife(model)),
    send(event) { desk.send(event); loop.wake(); },
    inspect: desk.inspect,
    // Nobody can see the character: no pictures and no timers until resume().
    pause() { desk.send({ type: 'release' }); loop.stop(); },
    resume() { if (!gone) loop.start(); },
    destroy() { gone = true; loop.stop(); live?.destroy(); },
  };
}
