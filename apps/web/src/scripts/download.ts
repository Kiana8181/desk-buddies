// The links are ordinary downloads. This colours the ones for the visitor's own system, and adds what to do
// with the file afterwards.
import { macChip, systemOf } from '../lib/system.js';

const panel = document.querySelector<HTMLElement>('.install-panel')!, next = panel.querySelector<HTMLElement>('.next')!;
panel.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement).closest<HTMLElement>('[data-next]');
  if (link) { next.textContent = link.dataset.next!; next.hidden = false; }
});

const system = systemOf(navigator);
if (system) {
  const chip = system === 'Mac' ? await macChip((navigator as { userAgentData?: any }).userAgentData) : null;
  for (const link of panel.querySelectorAll<HTMLElement>(`[data-detect=${system}] [data-next]`)) link.classList.toggle('primary', !chip || link.dataset.chip === chip);
}
