// The library window. main.js owns the truth and sends it as one state; this page shows it.
import { buddyMarkup, createPlayer } from '../../../packages/engine/player.js';
import { connectBrowser } from '../../../packages/engine/browser.js';
import { icon } from '../../../packages/design/icons.js';
import { actionsFor, listNote, matches, percent, rowWords } from './words.js';

const $ = (selector) => document.querySelector(selector);
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const withIcon = (el, name) => { el.insertAdjacentHTML('afterbegin', icon(name)); return el; };
for (const spot of document.querySelectorAll('[data-icon]')) spot.innerHTML = icon(spot.dataset.icon);

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('#stage'), actor = stage.querySelector('.actor'), scene = stage.querySelector('.scene'), search = $('#search'), tryIt = $('#try');
let state = null, filter = 'all';

// ---- the live preview ----
let player = null, shown = ''; // shown: which character, version and copy is on stage
connectBrowser({ send: (event) => player?.send(event) });
document.addEventListener('visibilitychange', () => (document.hidden ? player?.pause() : player?.resume()));

async function preview(character) {
  const wanted = `${character.id} ${character.version}`;
  if (shown === wanted) return;
  shown = wanted;
  player?.destroy(); player = null;
  actor.replaceChildren(); scene.hidden = true; $('#stage-note').hidden = true;
  const at = (name) => `/characters/${character.id}/${name}?version=${character.version}`;
  try {
    const answer = await fetch(at('manifest.json'));
    if (!answer.ok) throw new Error(String(answer.status));
    const manifest = await answer.json(); // main.js has checked it before it came here
    if (shown !== wanted) return; // somebody clicked on
    stage.style.setProperty('--sky-mid', manifest.scene.sky[1]);
    stage.style.setProperty('--sky-dark', manifest.scene.sky[2]);
    stage.style.setProperty('--sun', manifest.scene.light);
    scene.src = at('scene.svg'); scene.hidden = false;
    actor.innerHTML = buddyMarkup(manifest, at('picture.webp'));
    player = createPlayer(actor, manifest, { calm });
    player.load(at('model.iki'));
  } catch {
    if (shown !== wanted) return;
    shown = ''; // the next state tries again
    $('#stage-note').textContent = 'The preview needs an internet connection.';
    $('#stage-note').hidden = false;
  }
}

// ---- the list ----
const rows = new Map();
function rowFor(character) {
  let row = rows.get(character.id);
  if (!row) {
    row = make('button', 'app-row');
    row.type = 'button';
    row.dataset.character = character.id;
    const face = make('img');
    face.alt = ''; face.width = 43; face.height = 43; face.loading = 'lazy';
    row.append(face, make('span', 'app-row-name'), make('span', 'mark'));
    rows.set(character.id, row);
  }
  const [face, name, mark] = row.children, words = rowWords(character);
  const picture = `/characters/${character.id}/thumb.webp?version=${character.version}`;
  if (face.getAttribute('src') !== picture) face.src = picture;
  face.style.setProperty('--sky-dark', character.color);
  const look = JSON.stringify([character.name, words]);
  if (row.dataset.look !== look) { // leave the row alone when nothing about it changed
    row.dataset.look = look;
    name.replaceChildren(character.name, make('small', words.bad ? 'bad' : '', words.text));
    mark.className = words.active || words.badge ? 'state' : words.bad ? 'bad' : '';
    mark.replaceChildren();
    if (words.active) mark.append(make('span', 'status-dot'), 'Active');
    else if (words.badge) mark.textContent = words.badge;
    else withIcon(mark, words.icon);
  }
  return row;
}

function showList() {
  const list = $('#list'), visible = state.characters.filter((c) => matches(c, filter, search.value));
  const wanted = visible.map((c) => { const row = rowFor(c); row.setAttribute('aria-current', String(c.id === state.selected)); return row; });
  if (wanted.length !== list.children.length || wanted.some((row, i) => list.children[i] !== row)) list.replaceChildren(...wanted);
  const note = listNote(state, visible.length, filter, search.value), place = $('#list-note');
  place.hidden = !note;
  if (note) { place.firstElementChild.textContent = note.text; place.lastElementChild.hidden = !note.retry; }
}

// ---- name and buttons ----
let actionsLook = '';
function showActions(character) {
  const plan = character ? actionsFor(character) : { buttons: [] }, { progress, ...rest } = plan, place = $('#actions');
  const look = JSON.stringify([character?.id, rest, progress === undefined]);
  if (look !== actionsLook) { // new buttons would take the focus away from the ones being used
    const hadFocus = place.contains(document.activeElement);
    actionsLook = look;
    place.replaceChildren();
    if (progress !== undefined) {
      const box = make('div', 'progress'), bar = make('progress');
      bar.max = 1; bar.setAttribute('aria-label', `Downloading ${character.name}`);
      box.append(make('span'), bar); place.append(box);
    }
    if (plan.onDesktop) { const on = make('span', 'state'); on.append(make('span', 'status-dot'), 'On desktop'); place.append(on); }
    for (const { do: action, label, icon: name, look: style = '' } of plan.buttons) {
      const button = make('button', `btn ${style}`, label);
      button.type = 'button'; button.dataset.do = action; button.dataset.id = character.id;
      place.append(name ? withIcon(button, name) : button);
    }
    if (plan.problem) { const p = make('p', 'problem', plan.problem); p.setAttribute('role', 'alert'); place.append(p); }
    if (hadFocus) place.querySelector('button')?.focus();
  }
  if (progress !== undefined) { place.querySelector('.progress span').textContent = `Downloading ${percent(progress)}`; place.querySelector('progress').value = progress; }
}

function show(next) {
  if (!next) return;
  state = next;
  const character = state.characters.find((c) => c.id === state.selected);
  showList();
  showActions(character);
  const label = $('#stage-label');
  label.hidden = !character;
  tryIt.disabled = !character;
  if (character) {
    label.textContent = `Preview · ${character.name}`;
    tryIt.placeholder = `Say hello to ${character.name}…`;
    $('#name').textContent = character.name;
    $('#about').textContent = `${character.role} · ${(character.size / 1e6).toFixed(2)} MB`;
    preview(character);
  }
  $('#count').textContent = `${state.characters.filter((c) => c.installed).length} installed`;
  $('#notice').textContent = state.notice || state.startup.hint || state.limits;
  $('#everywhere').hidden = !state.offer;
  $('#active').textContent = state.characters.find((c) => c.active)?.name ?? 'None';
  const fresh = $('#new-version');
  fresh.hidden = !state.newer;
  fresh.lastElementChild.textContent = `Get version ${state.newer}`;
  const startup = $('#startup'), box = startup.querySelector('input');
  box.checked = state.startup.on; box.disabled = !state.startup.possible;
  startup.title = state.startup.hint;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button, input[data-do]');
  if (!button) return;
  const { window: control, do: action, id, character, filter: choice } = button.dataset;
  if (control) window.library.window(control);
  if (character) window.library.do('select', character);
  if (action) window.library.do(action, id);
  if (choice) {
    filter = choice;
    for (const b of document.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', String(b === button));
    showList();
  }
});
search.addEventListener('input', () => state && showList());
window.library.onState(show);
show(await window.library.state());
