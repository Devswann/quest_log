FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm build:server

FROM node:24-slim
WORKDIR /app
COPY --from=build /app/out ./out
COPY --from=build /app/dist/server.mjs ./dist/server.mjs
# The image's unprivileged user (ID 1000). It must own the mounted data folder.
USER node
EXPOSE 1337
CMD ["node", "dist/server.mjs"]
