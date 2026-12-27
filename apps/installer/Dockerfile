# Builds the finished installers for a release. Used in CI and on your own computer, never on the web server:
#   docker build -f apps/installer/Dockerfile --build-arg CATALOG_URL=https://example.com/catalog/v1/catalog.json --output build/installers .
# It needs no screen, because nothing of the app is started here.
# Every download below is pinned by its checksum: a changed file stops the build.
FROM scratch AS electron
ADD --checksum=sha256:995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3 https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip /win32-x64.zip
ADD --checksum=sha256:fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3 https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-linux-x64.zip /linux-x64.zip
ADD --checksum=sha256:4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-darwin-arm64.zip /darwin-arm64.zip
ADD --checksum=sha256:5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-darwin-x64.zip /darwin-x64.zip

# rcodesign puts Apple's kind of signature on an app without needing a Mac.
FROM scratch AS signer-arm64
ADD --checksum=sha256:4af92c87ddf52f5f2d1258a3b4e56c7dcb8f1b2468df744976c5f139e031961f https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/apple-codesign-0.29.0-aarch64-unknown-linux-musl.tar.gz /signer.tar.gz
FROM scratch AS signer-amd64
ADD --checksum=sha256:dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002 https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/apple-codesign-0.29.0-x86_64-unknown-linux-musl.tar.gz /signer.tar.gz
ARG TARGETARCH
FROM signer-${TARGETARCH} AS signer

FROM node:24-trixie-slim AS tools
RUN apt-get update && apt-get install -y --no-install-recommends nsis osslsigncode unzip zip && rm -rf /var/lib/apt/lists/*
COPY --from=signer /signer.tar.gz /tmp/
RUN tar -xzf /tmp/signer.tar.gz -C /usr/local/bin --strip-components=1 --wildcards '*/rcodesign' && rm /tmp/signer.tar.gz && rcodesign --version
WORKDIR /repo/apps/installer
COPY apps/installer/package.json apps/installer/package-lock.json ./
# --force: the parts for macOS are installed on Linux on purpose, they are only copied.
RUN npm ci --force --ignore-scripts --no-audit --no-fund
COPY pnpm-workspace.yaml /repo/
COPY tools/root.js /repo/tools/
COPY apps/desktop /repo/apps/desktop
COPY packages /repo/packages
COPY apps/installer ./
# Where every installed app looks for characters. It has to be the real address, so there is no default.
ARG CATALOG_URL
ENV CATALOG_URL=$CATALOG_URL
# The certificates are optional. Without them the installers are complete, but the systems warn before the first start.
ENV MAC_P12=/run/secrets/mac_p12 MAC_P12_PASSWORD_FILE=/run/secrets/mac_p12_password NOTARY_KEY=/run/secrets/notary_key WINDOWS_P12=/run/secrets/windows_p12 WINDOWS_P12_PASSWORD_FILE=/run/secrets/windows_p12_password

FROM tools AS linux
RUN --mount=from=electron,target=/electron node build.js linux /electron /out
FROM tools AS windows
RUN --mount=from=electron,target=/electron --mount=type=secret,id=windows_p12 --mount=type=secret,id=windows_p12_password node build.js windows /electron /out
FROM tools AS mac-arm64
RUN --mount=from=electron,target=/electron --mount=type=secret,id=mac_p12 --mount=type=secret,id=mac_p12_password --mount=type=secret,id=notary_key node build.js mac-arm64 /electron /out
FROM tools AS mac-x64
RUN --mount=from=electron,target=/electron --mount=type=secret,id=mac_p12 --mount=type=secret,id=mac_p12_password --mount=type=secret,id=notary_key node build.js mac-x64 /electron /out

FROM scratch
COPY --from=linux /out /
COPY --from=windows /out /
COPY --from=mac-arm64 /out /
COPY --from=mac-x64 /out /
