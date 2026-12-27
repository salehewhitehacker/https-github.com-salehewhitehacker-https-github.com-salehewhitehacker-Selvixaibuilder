ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-slim AS base

WORKDIR /app

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --engine-strict=false --no-audit --no-fund

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --include=dev --engine-strict=false --no-audit --no-fund
COPY . .
RUN NODE_OPTIONS="--max-old-space-size=2048" npm run build

FROM base AS runtime
ENV NODE_ENV="production"

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.cjs ./server.cjs
COPY --from=build /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=build /app/supabase ./supabase
COPY --from=build /app/migrations ./migrations

EXPOSE 3000

CMD ["node", "server.cjs"]
