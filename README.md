<div align="center">

# Desk Buddies

A little character sits in the corner of your screen. It types when you type, follows your mouse and dozes off when you take a break.

<img src=".github/images/home.webp" alt="The website: a character at a small desk in a moonlit forest" width="860">

</div>

## What it is

- **A website** to meet the characters. Every one of them is live: type on the page and its hands move.
- **A desktop app** for macOS, Windows and Linux with a library. Pick a character, download only that one (about 1 MB) and put it on your desktop. Downloaded characters work offline.
- **A pipeline** that turns a folder of artwork into a small, versioned pack. A new character reaches every installed app without a new release.

Privacy is part of the design: the app only learns _that_ a key was pressed, never which one, and nothing about you leaves your computer. No account, no analytics.

<table>
<tr>
<td width="50%"><img src=".github/images/library.webp" alt="The desktop library with a preview and a list of characters"></td>
<td width="50%"><img src=".github/images/characters.webp" alt="The gallery with search and categories"></td>
</tr>
<tr><td align="center">The library in the desktop app</td><td align="center">The gallery on the website</td></tr>
</table>

## How it works

```mermaid
flowchart LR
  art["characters/"] -->|npm run packs| packs["versioned packs<br>+ catalog"]
  packs --> web["website container"]
  packs -.->|optional| cdn["object storage / CDN"]
  code["apps/desktop"] -->|release CI, once| inst["4 installers"] --> gh["GitHub release"]
  web -->|links to| gh
  web -->|catalog and packs| app["installed app"]
  cdn -.-> app
```

| Folder             |                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `packages/engine`  | State, desk and hands, animation loop. Shared by the website and the app                           |
| `packages/catalog` | The format of packs and catalog, with its validation. Used by builder, website and app             |
| `packages/design`  | Colours, fonts and icons                                                                           |
| `apps/web`         | The Astro website and its container                                                                |
| `apps/desktop`     | The Electron app: `main.js` connects it to the system, `lib/` holds the logic, `ui/` the two pages |
| `apps/installer`   | Packs the app for every system, in Docker                                                          |
| `characters`       | One folder per character                                                                           |
| `tools`            | Pack builder, publisher, benchmarks, a small static server                                         |

### Decisions, and what they cost

- **One app, many small packs.** Before, each character had its own 110 MB installer built on demand. Now the app is built once per release and nothing is built when somebody clicks. The price: the first character needs a connection.
- **Packs are data, not code.** The app accepts five known files, checks every value of the manifest, and compares size and SHA-256 with the catalog before a pack is moved into place in one step. An interrupted download leaves nothing half-installed, and the next try continues with the missing files.
- **Published versions never change.** Their addresses can be cached for a year. Only the catalog is checked again, and it is published last, after every file it names has been seen in the storage.
- **`runtime` instead of app versions.** A pack that needs newer app features carries a higher number. Older apps show it as "Needs a newer app" and keep working.
- **The app does not replace itself.** The catalog names the newest version. An older app then shows "Get version …" in the library and the tray, which opens the download section of the website. It never downloads or runs an installer on its own.
- **HTTPS and hashes, no signature on the catalog.** Whoever controls the catalog's address controls the characters. Since packs hold no code, that was judged enough.
- **The buddy only works when it can be seen.** Drawing and listening stop while it is hidden, and on macOS also while the screen is locked or off. A quiet buddy draws 20 pictures a second, a sleeping one 10, and the next key wakes it within about a tenth of a second.

## Platforms

|                                        | Typing is noticed through                                    | Good to know                                                |
| -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| **macOS 13+**, Apple silicon and Intel | The system's own event counters, no Accessibility permission | A press has no "released" moment, so every tap lasts 110 ms |
| **Windows 10/11**, x64                 | A global hook (`uiohook-napi`)                               |                                                             |
| **Linux**, x64, Debian and Ubuntu      | The same hook, on X11 and XWayland                           | See below                                                   |

**Linux and Wayland.** Wayland lets no app see typing in other windows, stay on top or choose its own place. The app therefore runs through XWayland. There it hears every X11 app, but over native Wayland windows, such as Chrome, the cursor stands still and typing is not noticed.

On GNOME 50 an optional [extension](apps/installer/linux/desk-buddies@kiana-hashemi.ir/extension.js) fills most of that gap. The package installs it turned off. The library then shows a button, "React in all apps". It explains what it does, asks, and turns the extension on; right after installing it needs one log out and in. The same by hand, after logging out and in once:

```bash
gnome-extensions enable desk-buddies@kiana-hashemi.ir
```

It tells the app two things, over a socket only you can open: where the cursor is on its screen, and that there was some input while the cursor rested. In a Wayland window a key, a click and the wheel therefore all look like one tap of the hand. It is a sign of typing, not a count: keys and clicks during a mouse move or right after it are missed, very quick ones run together, and a key that is held taps several times. Which key it was is never known. X11 apps keep their exact reactions.

The tray icon needs a desktop that shows them; on plain GNOME that is an extension. Opening the app again always opens the library, so nothing depends on the tray.

**Run at startup** is turned on once, at the first start, and can be switched off in the library or the tray. After that the system has the last word: the app never turns it back on. On macOS this needs the app in Applications.

**What was tried where**

|                      | Packaged app                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| macOS, Apple silicon | Used for real: install, switch, offline, tray, startup item, relaunch, links                             |
| Linux                | The same scenarios on Ubuntu 24.04 (x64, Xvfb, in Docker), plus real key presses through the hook        |
| Windows              | Installer, shortcut, link and uninstaller under Wine. **The app itself has not run on real Windows yet** |
| macOS, Intel         | The same scenarios on an Apple silicon Mac through Rosetta. Not on a real Intel Mac                      |

The `Packages` workflow repeats the scenarios on real machines of all four kinds.

## Working on it

You need Node 24, pnpm 10 and, for installers and the container, Docker.

```bash
pnpm install
npm run dev        # website with packs and catalog on http://localhost:4321
npm run desktop    # the app from the source, in a second terminal
```

|                                 |                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm test`, `npm run coverage`  | Unit tests; coverage has thresholds                                                                   |
| `npm run lint`, `npm run check` | ESLint; types of the website                                                                          |
| `npm run build`                 | Packs and the finished website in `apps/web/dist`                                                     |
| `npm run test:web`              | The finished website in a browser, also with 100 characters (once: `npx playwright install chromium`) |
| `npm run test:desktop`          | The real app. `DESK_BUDDIES_APP=<program>` tests a packaged one                                       |
| `npm run test:hook`             | The real keyboard hook, needs Linux with an X display and `xdotool`                                   |

### Add a character

1. Make `characters/<id>/` with `model.iki` ([Iki](packages/engine/vendor/LICENSE) model), `picture.webp` (1100 × 1100, transparent), `scene.svg` and `manifest.json`. Copy a manifest from a neighbour; the builder names every mistake.
2. `npm run thumbs` makes `thumb.webp`. Look at it in the playground: `node tools/serve.js . 5173`, then `/playground/?character=<id>`.
3. `npm run packs`. To change a published character, raise `version` in its manifest; the publisher refuses a changed pack with an old number.

Which characters the homepage shows is in `characters/site.json`.

## Releasing

Set two repository variables once: `SITE_URL` (`https://your.domain`) and `CATALOG_URL` (`https://your.domain/catalog/v1/catalog.json`). **The catalog address is built into every installed app, so choose one that stays.** Then raise `version` in `apps/installer/package.json` and:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

CI runs all checks, builds the four installers without a screen, tries each on its own system, publishes them with `SHA256SUMS` as a GitHub release, and pushes the web image to GitHub's registry.

Update the website **after** the release has finished, because its catalog is what tells installed apps about the new version. With a CDN the release does that part itself.

Building them on your own computer:

```bash
docker build -f apps/installer/Dockerfile --build-arg CATALOG_URL=https://your.domain/catalog/v1/catalog.json --output build/installers .
```

Only publish installers built with the real address: one built for `localhost` finds no characters on anybody else's computer.

The build proves that nothing is missing without starting the app: it follows every import and reads the processor type from each native file. Loading the keyboard hook would end the build with "Couldn't find per display information", because it connects to the screen as soon as it is imported.

### Signing

Without certificates everything works, but macOS and Windows warn before the first start. The website explains the way around. With these repository secrets the same build signs:

| Secret                                       | What it is                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `MAC_P12_BASE64`, `MAC_P12_PASSWORD`         | "Developer ID Application" certificate from a paid Apple Developer account, exported as `.p12`: `base64 -i cert.p12`         |
| `NOTARY_KEY_JSON`                            | App Store Connect API key for notarization, made with `rcodesign encode-app-store-connect-api-key`                           |
| `WINDOWS_P12_BASE64`, `WINDOWS_P12_PASSWORD` | Windows code signing certificate as `.p12`. Certificates on a hardware token or in a cloud service need another signing step |

The identities stay the same for good: `app.desk-buddies` on macOS and Windows, `desk-buddies` as the Linux package. Changing them would lose people's settings and startup choice.

## Running the website

The container only serves files, on port 8080 inside, without root and with a read-only disk. It publishes no port: [Nginx Proxy Manager](https://nginxproxymanager.com/) owns domains, access and HTTPS. Both share the Docker network `proxy_net`.

```bash
cp .env.example .env               # write your domain in it
docker network create proxy_net    # only if the proxy has not made it yet
docker compose up -d --build       # or set WEB_IMAGE and pull the released one
```

In Nginx Proxy Manager add a proxy host for your domain: scheme `http`, host `desk-buddies`, port `8080`, and ask for a certificate in its SSL tab. Leave "Cache Assets" off, the website sends its own cache rules.

At home, without a proxy:

```bash
docker compose -f compose.yaml -f compose.local.yaml up --build    # http://localhost:8080
```

**With a CDN.** The container brings catalog and packs along, which is enough to begin with. For more traffic, publish them to any S3-compatible storage and set `ASSETS_URL`:

```bash
npm run packs && node tools/packs/publish.js s3://bucket
```

The `Characters` workflow does this for every change in `characters/` once `CDN_BUCKET` is set (also `CDN_ENDPOINT`, `CDN_REGION`, and the secrets `CDN_KEY_ID` and `CDN_KEY_SECRET`). Installed apps keep asking the address they were built with, and the website sends them on to the CDN, so `CATALOG_URL` never has to change. Apps find new characters by themselves; only their pages on the website need a new web image. The storage has to allow requests from the website (CORS).

## Measured

Old: the last version with one installer per character. New: this one. Same Mac (M3, 24 GB, macOS 27.3, on battery), same character at the same size, back to back, 30 seconds each, nobody touching the computer. The numbers cover all processes of the app.

|                                                                        | Old                   | New                           |
| ---------------------------------------------------------------------- | --------------------- | ----------------------------- |
| Hidden: processor, of one core                                         | 25 %                  | **0.2 %**                     |
| Hidden: memory                                                         | 266 MB                | **143 MB**                    |
| Visible, asleep: processor                                             | 26 %                  | **13 %**                      |
| Visible, asleep: graphics chip                                         | 6.9 %                 | **3.5 %**                     |
| Typing and moving: processor                                           | 44–55 %               | 51 %                          |
| Visible: memory                                                        | 265–282 MB            | 287–305 MB                    |
| Library open next to a sleeping buddy                                  |                       | 24 %, 349 MB                  |
| Energy, the "power" column of `top`, no unit: typing / asleep / hidden | 44–55 / 25–27 / 26–28 | 51 / **13** / **0.1**         |
| Moving buddy after the very first start (one or two samples)           | 2.8–5.5 s             | 3.7 s                         |
| Moving buddy after a warm start (median)                               | 0.37 s                | 0.45 s, with the library open |

Typing costs what it did before; most of that is the graphics process putting a see-through window together 60 times a second. A visible buddy needs slightly more memory, and a start slightly longer, because the library opens too.

The typing was sent to the buddy's page, not to the computer, so the small cost of noticing real keys is missing from that row in both columns.

| Download                          | Old, per character | New            |
| --------------------------------- | ------------------ | -------------- |
| macOS, Apple silicon              | 121.4 MB           | 119.0 MB       |
| macOS, Intel                      | 127.4 MB           | 125.0 MB       |
| Windows                           | 109.7 MB           | 108.4 MB       |
| Linux                             | 106.9 MB           | 89.0 MB        |
| Installed, macOS on Apple silicon | 263 MB             | 259 MB         |
| Each further character            | the same again     | **0.9–1.1 MB** |

| First visit, from the container | Old                 | New                     |
| ------------------------------- | ------------------- | ----------------------- |
| Homepage                        | 17 requests, 870 kB | 12 requests, **179 kB** |
| Characters                      | 10 requests, 333 kB | 8 requests, **121 kB**  |
| One character, alive            | 14 requests, 847 kB | 10 requests, **498 kB** |

With 100 characters the homepage still loads three cards and the gallery twelve per page, no model is fetched before a character is opened, and the search needs one list of 31 kB before compression.

Repeat it with `tools/bench/measure.mjs` (a packaged macOS app) and `tools/bench/website.mjs`. Not measured: energy in watts and a truly cold disk cache, which need administrator rights, and anything on real Windows or Linux hardware.

## Licences

The animation engine in `packages/engine/vendor` is Iki, under the [MIT licence](packages/engine/vendor/LICENSE). The fonts and their licences are in [`packages/design/fonts`](packages/design/fonts/README.md). The installers carry the notices of Electron and Chromium.

Made by [Kiana Hashemi](https://kiana-hashemi.ir/).
