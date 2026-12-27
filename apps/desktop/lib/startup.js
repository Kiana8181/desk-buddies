// "Run at startup", with each system's own means. The system has the last word: somebody who turns it off in
// System Settings or the Task Manager is never overruled.
import fs from 'node:fs/promises';
import path from 'node:path';

export const LOGIN_FLAG = '--at-login';

const autostart = (exe) => `[Desktop Entry]
Type=Application
Name=Desk Buddies
Comment=Brings your buddy back when you log in
Exec=${exe} ${LOGIN_FLAG}
TryExec=${exe}
Icon=desk-buddies
Terminal=false
X-GNOME-Autostart-enabled=true
`;

export function createStartup({ app, platform, packaged, exe, home, env = {}, args = [] }) {
  const file = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'autostart', 'desk-buddies.desktop');

  function obstacle() {
    if (!packaged) return 'Only the installed app can run at startup.';
    // macOS runs a freshly downloaded app from a temporary place. Registering that place would break at the next login.
    if (platform === 'darwin' && !['/Applications/', path.join(home, 'Applications/')].some((dir) => exe.startsWith(dir))) return 'Move Desk Buddies to Applications first.';
    return '';
  }
  const own = { path: exe, args: [LOGIN_FLAG] }; // Windows compares both

  return {
    obstacle,
    atLogin: () => (platform === 'darwin' ? app.getLoginItemSettings().wasOpenedAtLogin === true : args.includes(LOGIN_FLAG)),

    async isOn() {
      if (platform === 'darwin') return app.getLoginItemSettings().status === 'enabled';
      if (platform === 'win32') { const s = app.getLoginItemSettings(own); return s.openAtLogin && s.executableWillLaunchAtLogin; }
      const text = await fs.readFile(file, 'utf8').catch(() => '');
      return text !== '' && !/^(Hidden=true|X-GNOME-Autostart-enabled=false)\s*$/m.test(text);
    },

    // macOS may want the person to agree in System Settings.
    needsApproval: () => platform === 'darwin' && app.getLoginItemSettings().status === 'requires-approval',

    async set(on) {
      if (platform === 'darwin') return app.setLoginItemSettings({ openAtLogin: on });
      if (platform === 'win32') return app.setLoginItemSettings({ openAtLogin: on, enabled: on, ...own });
      if (!on) return fs.rm(file, { force: true });
      await fs.mkdir(path.dirname(file), { recursive: true });
      return fs.writeFile(file, autostart(exe));
    },
  };
}
