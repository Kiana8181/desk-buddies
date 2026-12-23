# Desk Buddies

Cute original characters that sit in the corner of your screen, type when you type and move their mouse when you move yours.

Status: the website and a first desktop build work. Installers are not built yet.

    docker compose up --build      # the website, on http://localhost:8080
    pnpm --filter web dev          # the website while editing it
    pnpm install && pnpm desktop   # the desktop buddy
    npm test                 # engine tests, no dependencies to install

- `packages/engine`: state and animation, shared by the website and the desktop app
- `apps/desktop`: the Electron app
- `apps/web`: the Astro website
- `characters`: one folder per character (model, picture, background, manifest)
- `playground`: browser page for trying a character
- `docs`: learning notes in Persian
