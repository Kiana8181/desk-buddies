import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import path from 'node:path';
import { createGnome } from './gnome.js';
import { tempDir } from '../../../tests/help/pack.js';

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sockets = [], sent = [], clock = { at: 1000 };
  const plain = { on: false, start() { plain.on = true; }, stop() { plain.on = false; } };
  const connect = () => {
    const socket = Object.assign(new EventEmitter(), { setEncoding() {}, destroy() { socket.destroyed = true; } });
    sockets.push(socket);
    return socket;
  };
  let changes = 0;
  const gnome = createGnome({ path: 'x', pointer: plain, send: (e) => sent.push(e), onChange: () => { changes++; }, connect, now: () => clock.at });
  return { gnome, plain, sockets, sent, clock, changes: () => changes };
}

test('the extension takes over the cursor, and hands it back when it goes away', (t) => {
  const { gnome, plain, sockets, sent, changes } = setup(t);
  gnome.pointer.start(); gnome.pointer.start();
  assert.deepEqual([sockets.length, plain.on], [1, true]);
  sockets[0].emit('data', '0.5 -0.');
  assert.equal(plain.on, true, 'half a line says nothing yet');
  sockets[0].emit('data', '25 0\nnonsense\n1 2\n0.5 -0.25 1\n');
  assert.deepEqual([sent, plain.on, changes()], [[{ type: 'pointerMove', x: 0.5, y: -0.25 }], false, 1]);
  sockets[0].emit('error', new Error('gone')); sockets[0].emit('close');
  assert.deepEqual([plain.on, changes()], [true, 2]);
  t.mock.timers.tick(5000);
  assert.equal(sockets.length, 2, 'it asks again');
  gnome.pointer.stop();
  assert.deepEqual([plain.on, sockets[1].destroyed], [false, true]);
  sockets[1].emit('data', '0 0 0\n'); sockets[1].emit('close');
  t.mock.timers.tick(5000);
  assert.deepEqual([plain.on, changes(), sockets.length], [false, 2, 2], 'a late word from the old line changes nothing');
  gnome.pointer.stop();
});

test('input over a Wayland window becomes one tap, and the usual hook goes on', (t) => {
  const { gnome, sockets, clock } = setup(t), heard = [];
  let hooked = false;
  const stop = gnome.withTaps((hear) => { hooked = true; hear({ type: 'buttonDown' }); return () => { hooked = false; }; })((e) => heard.push(e.type));
  gnome.pointer.start();
  sockets[0].emit('data', '0 0 7\n'); // what happened before we listened does not count
  t.mock.timers.tick(40);
  assert.deepEqual([hooked, heard], [true, ['buttonDown']]);
  sockets[0].emit('data', '0 0 8\n'); clock.at += 80;
  sockets[0].emit('data', '0 0 9\n'); // the same key coming up
  t.mock.timers.tick(40);
  assert.deepEqual(heard, ['buttonDown', 'keyDown']);
  clock.at += 100; sockets[0].emit('data', '0 0 10\n');
  t.mock.timers.tick(40);
  assert.deepEqual(heard, ['buttonDown', 'keyDown', 'keyUp', 'keyDown']);
  stop();
  clock.at += 500; sockets[0].emit('data', '0 0 11\n');
  t.mock.timers.tick(500);
  assert.deepEqual([hooked, heard.length], [false, 4]);
  gnome.pointer.stop();
});

test('it speaks over a real socket, and a missing one is no disaster', { skip: process.platform === 'win32' && 'needs a Unix socket' }, async (t) => {
  const file = path.join(await tempDir(t), 's');
  let starts = 0;
  const plain = { start() { starts++; }, stop() {} };
  const missing = createGnome({ path: file, pointer: plain, send() {} });
  missing.pointer.start();
  await new Promise((done) => { setTimeout(done, 30); });
  assert.equal(starts, 2, 'the usual way goes on');
  missing.pointer.stop();
  const server = net.createServer((client) => client.write('0.1 0.2 0\n'));
  await new Promise((done) => { server.listen(file, done); });
  const event = await new Promise((done) => {
    const gnome = createGnome({ path: file, pointer: plain, send: (e) => { gnome.pointer.stop(); done(e); } });
    gnome.pointer.start();
  });
  assert.deepEqual(event, { type: 'pointerMove', x: 0.1, y: 0.2 });
  await new Promise((done) => { server.close(done); });
});
