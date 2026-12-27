// The links are ordinary downloads. This only adds what to do with the file afterwards.
const panel = document.querySelector<HTMLElement>('.install-panel')!, next = panel.querySelector<HTMLElement>('.next')!;
panel.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement).closest<HTMLElement>('[data-next]');
  if (link) { next.textContent = link.dataset.next!; next.hidden = false; }
});
