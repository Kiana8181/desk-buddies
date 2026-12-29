// GNOME on Wayland: listens to our optional GNOME extension, which knows the cursor and "something was pressed"
// also over native Wayland windows. Without the extension everything stays as it was.
import net from 'node:net';
import { watchCounters } from './counters.js';

const RETRY_MS = 5000; // the extension can be turned on at any time
const APART_MS = 120; // pressing and releasing a key are both input, but one tap

// pointer: the usual way to follow the cursor, for as long as the extension is silent.
export function createGnome({ path, pointer, send, onChange = () => {}, connect = net.connect, now = () => performance.now() }) {
  let socket = null, retry = null, live = false, taps = 0;

  function setLive(on) {
    if (live === on) return;
    live = on;
    if (live) pointer.stop();
    onChange();
  }
  function open() {
    const mine = socket = connect(path);
    let rest = '', x, y, count, tappedAt = -Infinity;
    mine.setEncoding('utf8');
    mine.on('data', (text) => {
      if (mine !== socket) return;
      const lines = (rest + text).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        const next = line.split(' ').map(Number);
        if (next.length !== 3 || !next.every(Number.isFinite)) continue;
        setLive(true);
        if (next[0] !== x || next[1] !== y) send({ type: 'pointerMove', x: next[0], y: next[1] });
        if (count !== undefined && next[2] !== count && now() - tappedAt >= APART_MS) { taps++; tappedAt = now(); }
        [x, y, count] = next;
      }
    });
    mine.on('error', () => {}); // "close" follows
    mine.on('close', () => {
      if (mine !== socket) return;
      setLive(false);
      pointer.start();
      retry = setTimeout(open, RETRY_MS);
    });
  }

  return {
    pointer: {
      start() { if (!socket) { pointer.start(); open(); } },
      stop() {
        const old = socket;
        socket = null;
        clearTimeout(retry);
        old?.destroy();
        pointer.stop();
        setLive(false);
      },
    },
    // Adds the taps to the usual hook, which still hears every X11 app.
    withTaps: (startInput) => (hear) => {
      const stopHook = startInput(hear), stopTaps = watchCounters(() => ({ keys: taps, button: false }), hear);
      return () => { stopTaps(); stopHook(); };
    },
  };
}
