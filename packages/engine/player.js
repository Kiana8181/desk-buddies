// Puts a character together: a picture that is there at once, the moving model that
// replaces it when it has loaded, and the desk with the hands in front.
import { VIEW, createDesk, deskMarkup } from './desk.js';
import { createIkiBody } from './body.js';

const [X, Y, W, H] = VIEW, CANVAS = 1100; // models and pictures are 1100 x 1100
const pct = (n) => `${+(n * 100).toFixed(4)}%`;
const body = `position:absolute;left:${pct(-X / W)};top:${pct(-Y / H)};width:${pct(CANVAS / W)};height:${pct(CANVAS / H)}`;

// Plain text, so the website can put it in the page at build time. It already looks complete.
export function buddyMarkup(manifest, picture) {
  return `<div data-buddy style="position:relative;overflow:hidden;aspect-ratio:${W}/${H}"><img src="${picture}" alt="" style="${body};max-width:none">`
    + `<canvas style="${body};visibility:hidden"></canvas><div style="position:absolute;inset:0">${deskMarkup(manifest.desk)}</div></div>`;
}

// root: an element that contains buddyMarkup(). model: address of the .iki file.
export function createPlayer(root, manifest, { model, calm = false }) { // calm: no idle swaying, for reduced motion
  const canvas = root.querySelector('canvas'), picture = root.querySelector('img');
  const desk = createDesk(root.querySelector('svg'), manifest.desk);
  let live = null, gone = false;

  const ready = createIkiBody(canvas, model, desk, { calm }).then((made) => {
    if (gone) return made.destroy(); // someone else took the stage while this was loading
    live = made;
    desk.sew(live.follow); // from now on the sleeves move with the clothes
    live.player.renderFrame();
    canvas.style.visibility = '';
    picture.style.visibility = 'hidden';
  }).catch((error) => { console.warn('The model could not start, so the still picture stays.', error); });

  return {
    ready,
    send: desk.send,
    inspect: desk.inspect,
    destroy() { gone = true; desk.destroy(); live?.destroy(); },
  };
}
