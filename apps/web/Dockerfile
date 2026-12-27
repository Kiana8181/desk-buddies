# Stage 1 makes the packs and the pages, stage 2 serves them. Node and the source code stay behind in stage 1.
FROM node:24-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@10
ENV ASTRO_TELEMETRY_DISABLED=1

# Dependencies first: Docker reuses this layer until the lockfile changes. No scripts: Electron and the test
# browser would be downloaded for nothing.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter web --filter desk-buddies

COPY tools tools
COPY packages packages
COPY characters characters
COPY apps/installer/files.js apps/installer/package.json apps/installer/
RUN node tools/packs/build.js

COPY apps/web apps/web
# SITE_URL: the public address. ASSETS_URL: only when a CDN serves the characters. DOWNLOADS_URL: only when
# the installers are somewhere else than in the GitHub release.
ARG SITE_URL=http://localhost:8080 ASSETS_URL= DOWNLOADS_URL=
RUN SITE_URL=$SITE_URL ASSETS_URL=$ASSETS_URL DOWNLOADS_URL=$DOWNLOADS_URL pnpm --filter web build
# Pack the text files once and well, here and not at every request.
RUN find apps/web/dist -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.iki' -o -name '*.svg' -o -name '*.xml' \) -size +1k -exec gzip -9 -k {} +
# The pages may talk to the CDN, if there is one, and to nobody else.
COPY apps/web/nginx.conf /nginx.conf
RUN cdn=$(echo "$ASSETS_URL" | sed -E 's#^(https?://[^/]+).*#\1#') && sed -i "s#__CDN__#$cdn#g" /nginx.conf
# Installed apps keep asking the address they were built with. With a CDN, this website sends them on.
RUN to=${ASSETS_URL%/}; if [ -n "$to" ]; then sed -i "s#\# __MOVED__#location ~ ^/(catalog|packs|art)/ { add_header Cache-Control no-cache; add_header Access-Control-Allow-Origin *; return 302 $to\$request_uri; }#" /nginx.conf; fi

# Runs without root and only ever hands out files.
FROM nginxinc/nginx-unprivileged:1-alpine
COPY --from=build /nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-interval=1s --start-period=10s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
