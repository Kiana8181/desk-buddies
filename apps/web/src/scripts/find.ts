// The link opens the app if it is installed. A browser never tells whether that worked, so when this page
// is still in front a moment later, offer the app itself.
const button = document.querySelector<HTMLElement>('[data-find]')!, help = document.querySelector<HTMLElement>('.finding')!;
button.addEventListener('click', () => {
  const timer = setTimeout(() => { help.hidden = false; }, 1200);
  addEventListener('blur', () => clearTimeout(timer), { once: true });
});
