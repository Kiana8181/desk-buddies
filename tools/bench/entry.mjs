// Benchmark only. measure.mjs makes this file the entry of a throwaway copy of the packaged app.
// It starts the untouched app and lets the benchmark steer it over stdin. The typing is sent to the
// page over the app's own channel, so no real keystroke reaches any other program on the computer.
import { app } from 'electron';
import { createInterface } from 'node:readline';

app.setPath('userData', process.env.BENCH_USER_DATA);
const say = (event, data = {}) => process.stdout.write(`BENCH ${JSON.stringify({ event, at: Date.now(), ...data })}\n`);
const windows = [];
const overlay = () => windows.find((w) => !w.isDestroyed() && w.isAlwaysOnTop());
const library = () => windows.find((w) => !w.isDestroyed() && !w.isAlwaysOnTop());

app.on('browser-window-created', (_event, win) => {
  windows.push(win);
  win.once('show', () => say('shown', { overlay: win.isAlwaysOnTop() }));
  win.webContents.on('did-finish-load', async () => {
    // The canvas becomes visible at the moment the moving model has drawn its first picture.
    const live = await win.webContents.executeJavaScript(`new Promise((done) => {
      const look = () => { const c = document.querySelector('canvas'); c && c.style.visibility !== 'hidden' ? done(true) : setTimeout(look, 10); };
      look(); setTimeout(() => done(false), 15000);
    })`).catch(() => false);
    if (live) say('live', { overlay: !win.isDestroyed() && win.isAlwaysOnTop() });
  });
});

let typing = null;
function stopTyping() { clearInterval(typing); typing = null; }
function startTyping() {
  let step = 0;
  typing = setInterval(() => { // 30 pointer moves and 5 key presses a second
    const send = (event) => overlay()?.webContents.send('buddy:event', event);
    send({ type: 'pointerMove', x: Math.cos(step / 20), y: Math.sin(step / 20) });
    if (step % 6 === 0) send({ type: 'keyDown' });
    if (step % 6 === 2) send({ type: 'keyUp' });
    step++;
  }, 1000 / 30);
}

const commands = {
  active: startTyping,
  rest: stopTyping,
  hide: () => overlay().hide(),
  show: () => overlay().showInactive(),
  openLibrary: () => app.emit('second-instance', {}, [], ''),
  closeLibrary: () => library()?.close(),
  quit: () => app.quit(),
};
createInterface({ input: process.stdin }).on('line', (line) => { commands[line]?.(); say('did', { command: line }); });
await import(process.env.BENCH_MAIN);
