// The desktop "adapter": same engine as the website, events come from main.js.
import { buddyMarkup, createPlayer } from '../../../packages/engine/player.js';

const id = new URLSearchParams(location.search).get('character');
const pack = `/characters/${id}/`;
const manifest = await (await fetch(pack + 'manifest.json')).json();
document.body.insertAdjacentHTML('afterbegin', buddyMarkup(manifest, pack + manifest.picture));
const player = createPlayer(document.body, manifest);
player.load(pack + manifest.model);
window.buddy.onEvent((event) => player.send(event));
window.buddy.onVisible((visible) => (visible ? player.resume() : player.pause()));
