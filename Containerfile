# The digest fixes the exact files every build starts from. To move to a newer version, copy the index digest that Docker Hub shows for the tag.
FROM docker.io/library/node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base

FROM base AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/client/package.json packages/client/
COPY packages/server/package.json packages/server/
COPY packages/shared/package.json packages/shared/
COPY packages/site/package.json packages/site/
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
RUN npm ci --ignore-scripts --no-audit --no-fund && rm -rf /root/.npm
COPY tsconfig.base.json ./
COPY packages packages
# The one it is, such as 0.1.0. deploy/update.sh says it. Without it, the game calls itself a development version.
ARG VERSION
RUN npm run build

FROM base
ARG VERSION
LABEL org.opencontainers.image.title="Bitlets" \
      org.opencontainers.image.version="${VERSION:-dev}" \
      org.opencontainers.image.source="https://github.com/Pablomg02/bitlets" \
      org.opencontainers.image.licenses="AGPL-3.0-only"
ENV NODE_ENV=production DATA_DIR=/data
WORKDIR /app
COPY LICENSE LICENSE-ASSETS.md tools/backup/backup.ts tools/backup/daily.ts tools/backup/restore.ts ./
COPY packages/server/package.json packages/server/
# The only dependency that is not in the bundle: see the build script of the server.
COPY --from=build /app/node_modules/ws node_modules/ws
COPY --from=build /app/packages/server/dist packages/server/dist
COPY --from=build /app/packages/client/dist packages/client/dist
# A new volume takes its owner and permissions from this folder.
RUN install -d -o node -g node -m 700 /data
VOLUME /data
USER node
EXPOSE 8080
CMD ["node", "packages/server/dist/main.js"]
