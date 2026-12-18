# Build context MUST be the repository root, not server/motion-renderer.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-noto-cjk fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/alan
COPY package.json package-lock.json ./
COPY server/motion-renderer/package.json server/motion-renderer/package-lock.json ./server/motion-renderer/
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm ci --prefix server/motion-renderer --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force
COPY src/ ./src/
COPY server/motion-renderer/*.mjs ./server/motion-renderer/
ENV NODE_ENV=production ALAN_MOTION_CONTAINER=1 ALAN_MOTION_DIGESTS=/run/secrets/motion-digests
USER node
EXPOSE 8794
CMD ["node","server/motion-renderer/server.mjs"]
