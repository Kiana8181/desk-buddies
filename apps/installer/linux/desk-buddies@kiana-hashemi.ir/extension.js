// GNOME on Wayland: tells the Desk Buddies app what Wayland hides from it, and only while the app listens.
// PRIVACY: one line is "x y taps". x and y say where the cursor is on its screen, from -1 to 1. taps counts how
// often there was input while the cursor rested. GNOME only says "something happened just now", so this file
// does not know whether that was a key, a click or the wheel, and never which key.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const TICK_MS = 33, IDLE_MS = 1000, RESTED_MS = 150;

export default class DeskBuddies extends Extension {
  enable() {
    this._monitor = global.backend.get_core_idle_monitor();
    this._tracker = global.backend.get_cursor_tracker();
    this._client = null;
    this._timer = this._watch = this._motion = 0;
    // The folder belongs to this person alone, so nobody else on the computer can listen.
    this._path = GLib.build_filenamev([GLib.get_user_runtime_dir(), 'desk-buddies.sock']);
    GLib.unlink(this._path); // left behind by a crash
    this._service = new Gio.SocketService();
    this._service.add_address(Gio.UnixSocketAddress.new(this._path), Gio.SocketType.STREAM, Gio.SocketProtocol.DEFAULT, null);
    this._service.connect('incoming', (_service, client) => { this._welcome(client); return true; });
  }

  disable() {
    this._leave();
    this._service.stop();
    this._service.close();
    this._service = this._monitor = this._tracker = null;
    GLib.unlink(this._path);
  }

  _welcome(client) {
    this._leave();
    this._client = client;
    this._busy = false;
    this._sent = '';
    this._movedAt = this._taps = 0;
    this._inputAt = this._lastInput();
    // Also said for a move of less than a pixel or against the edge, so a slow hand is not taken for typing.
    this._motion = this._tracker.connect('position-invalidated', () => { this._movedAt = this._now(); });
    this._run();
  }

  _leave() {
    if (this._timer) GLib.source_remove(this._timer);
    if (this._watch) this._monitor.remove_watch(this._watch);
    if (this._motion) this._tracker.disconnect(this._motion);
    this._timer = this._watch = this._motion = 0;
    this._client?.close_async(GLib.PRIORITY_DEFAULT, null, null);
    this._client = null;
  }

  _now() { return GLib.get_monotonic_time() / 1000; }
  _lastInput() { return this._now() - this._monitor.get_idletime(); }

  // Looks 30 times a second while somebody is there, and not at all while nothing happens.
  _run() {
    this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, TICK_MS, () => {
      this._look();
      if (!this._client) return GLib.SOURCE_REMOVE;
      if (this._busy || this._monitor.get_idletime() < IDLE_MS) return GLib.SOURCE_CONTINUE;
      this._timer = 0;
      this._watch = this._monitor.add_user_active_watch(() => { this._watch = 0; this._run(); });
      return GLib.SOURCE_REMOVE;
    });
  }

  _look() {
    const [x, y] = global.get_pointer(), now = this._now(), inputAt = this._lastInput();
    // X11 apps are left out: there the app hears the keys and clicks itself.
    if (inputAt - this._inputAt > 5 && now - this._movedAt > RESTED_MS
      && global.display.focus_window?.get_client_type() !== Meta.WindowClientType.X11) this._taps++;
    this._inputAt = inputAt;

    const screen = Main.layoutManager.currentMonitor;
    if (!screen || this._busy) return; // a slow listener misses steps, it never holds up the desktop
    const part = (value, start, size) => ((value - start) / size * 2 - 1).toFixed(4);
    const line = `${part(x, screen.x, screen.width)} ${part(y, screen.y, screen.height)} ${this._taps}\n`;
    if (line === this._sent) return;
    this._sent = line;
    this._busy = true;
    const client = this._client;
    client.get_output_stream().write_all_async(new TextEncoder().encode(line), GLib.PRIORITY_DEFAULT, null, (stream, result) => {
      let gone = false;
      try { stream.write_all_finish(result); } catch { gone = true; } // the app was closed
      if (client !== this._client) return;
      this._busy = false;
      if (gone) this._leave();
    });
  }
}
