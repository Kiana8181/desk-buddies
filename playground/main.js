// A bare page for trying a character, with the engine's state printed below it.
import { buddyMarkup, createPlayer } from '../packages/engine/player.js';
import { connectBrowser } from '../packages/engine/browser.js';

const known = ['rowan']; // an allow-list, so the URL can't point us at any other file
const wanted = new URLSearchParams(location.search).get('character');
const pack = `../characters/${known.includes(wanted) ? wanted : known[0]}/`;
const manifest = await (await fetch(pack + 'manifest.json')).json();
const stage = document.querySelector('#stage');
// innerHTML is fine for artwork we ship ourselves. Never do this with uploaded files: they can contain scripts.
stage.innerHTML = buddyMarkup(manifest, pack + manifest.picture);
const player = createPlayer(stage, manifest, { model: pack + manifest.model });

connectBrowser(player);

const readout = document.querySelector('#readout');
setInterval(() => {
  const s = player.inspect();
  readout.textContent = `mood: ${s.mood}  keys held: ${s.heldKeys}  energy: ${s.energy.toFixed(2)}`;
}, 100);
