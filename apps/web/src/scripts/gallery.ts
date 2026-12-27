import { fromQuery, search, toQuery } from '../lib/search.js';

interface Listed { id: string; name: string; role: string; category: string; kind: string; color: string; tall: [string, string]; wide: [string, string] }
const STEP = 12;
const gallery = document.querySelector<HTMLElement>('[data-gallery]')!;
const input = gallery.querySelector<HTMLInputElement>('input')!, filters = [...gallery.querySelectorAll<HTMLButtonElement>('[data-filter]')];
const pages = gallery.querySelector<HTMLElement>('[data-pages]')!, results = gallery.querySelector<HTMLElement>('[data-results]')!;
const cards = results.querySelector<HTMLElement>('.cards')!, nobody = results.querySelector<HTMLElement>('.nobody')!, more = results.querySelector<HTMLButtonElement>('[data-more]')!;
const blank = gallery.querySelector('template')!.content.querySelector<HTMLElement>('.card')!;

let list: Promise<Listed[]> | null = null, category = '', found: Listed[] = [], shown = 0;
const load = () => (list ??= fetch('/characters/list.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((error) => { list = null; throw error; }));

function cardFor(c: Listed) {
  const card = blank.cloneNode(true) as HTMLAnchorElement, image = card.querySelector('img')!, set = ([small, large]: [string, string]) => `${small} 400w, ${large} 800w`;
  card.href = `/characters/${c.id}/`;
  card.querySelector('source')!.srcset = set(c.wide);
  image.srcset = set(c.tall); image.src = c.tall[0];
  image.style.setProperty('--sky-dark', c.color);
  card.querySelector('.meta')!.textContent = c.kind;
  card.querySelector('h2')!.textContent = c.name;
  card.querySelector('.role')!.textContent = c.role;
  return card;
}
function showMore() {
  cards.append(...found.slice(shown, shown + STEP).map(cardFor));
  shown = Math.min(shown + STEP, found.length);
  more.hidden = shown === found.length;
}

async function update() {
  const wish = { text: input.value, category }, query = toQuery(wish);
  history.replaceState(null, '', location.pathname + query);
  for (const f of filters) f.setAttribute('aria-pressed', String(f.dataset.filter === category));
  if (!query) { pages.hidden = false; results.hidden = true; return; }
  let everyone: Listed[] | null = null;
  try { everyone = await load(); } catch { /* said below */ }
  if (toQuery({ text: input.value, category }) !== query) return; // typed on meanwhile
  found = everyone ? search(everyone, wish) : [];
  shown = 0;
  cards.replaceChildren();
  showMore();
  nobody.textContent = everyone ? 'No characters found.' : 'The search needs a connection. Try again in a moment.';
  nobody.hidden = found.length > 0;
  pages.hidden = true; results.hidden = false;
}

input.addEventListener('input', update);
for (const f of filters) f.addEventListener('click', () => { category = f.dataset.filter!; update(); });
more.addEventListener('click', showMore);

const before = fromQuery(location.search);
if (before.text || before.category) {
  input.value = before.text;
  category = filters.some((f) => f.dataset.filter === before.category) ? before.category : '';
  update();
}
