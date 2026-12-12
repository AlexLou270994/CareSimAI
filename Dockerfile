FROM node:24.22.2-bookworm-slim@sha256:01d566e8d94d8c619591d78652babfccd3c6992a3dffa9ed5ab39e11cf6c70e9 AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM manifests AS build
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY apps/server/ apps/server/
COPY apps/web/ apps/web/
COPY packages/shared/ packages/shared/
RUN npm run build

FROM manifests AS runtime
RUN npm ci --omit=dev --workspace @caresim/server --workspace @caresim/shared --no-audit --no-fund \
    && install -d -o node -g node -m 0700 /app/data
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production CARESIM_MODE=server HOST=0.0.0.0 PORT=3001 CARESIM_DATA_FILE=/app/data/sessions.json
USER node
EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
