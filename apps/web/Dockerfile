# Stage 1 builds the pages, stage 2 serves them. Node and the source code
# stay behind in stage 1, so the image on the server is small.
FROM node:24-alpine AS build
WORKDIR /repo
RUN npm install --global pnpm@10
ENV ASTRO_TELEMETRY_DISABLED=1

# Dependencies first: Docker reuses this layer until the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web

COPY packages packages
COPY characters characters
COPY apps/web apps/web
ARG SITE_URL=http://localhost:8080
RUN SITE_URL=$SITE_URL pnpm --filter web build

FROM nginx:1-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
