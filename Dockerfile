FROM node:22-slim AS frontend-build
WORKDIR /app/ytb_download
COPY ytb_download/package*.json ./
RUN npm ci
COPY ytb_download/ ./
RUN npm run build-only

FROM node:22-slim AS backend-build
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app/backend

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY --from=backend-build /app/backend/dist ./dist
COPY --from=frontend-build /app/ytb_download/dist /app/frontend/dist

ENV PORT=3000
ENV FRONTEND_DIST=/app/frontend/dist
ENV DOWNLOAD_DIR=/app/Downloads
ENV DATA_DIR=/app/data

EXPOSE 3000
CMD ["node", "dist/index.js"]
