# Desk Buddies

Cute original characters that sit in the corner of your screen, type when you type and move their mouse when you move yours.

Status: the website and a first desktop build work. The website builds an installer with a single character when somebody asks for it.

    docker compose up --build      # the website and the installer service, on http://localhost:8080
    pnpm --filter web dev          # the website while editing it
    pnpm install && pnpm desktop   # the desktop buddy
    npm test                 # engine tests, no dependencies to install

On a server: copy `.env.example` to `.env`, write your domain in it and run the first command with `-d`. It gets its own HTTPS certificate. Details: `docs/06-deploy.md` (Persian).

- `packages/engine`: state and animation, shared by the website and the desktop app
- `apps/desktop`: the Electron app
- `apps/web`: the Astro website
- `apps/installer`: builds one character's installer on demand
- `characters`: one folder per character (model, picture, background, manifest)
- `playground`: browser page for trying a character
- `docs`: learning notes in Persian
