FROM node:22-bookworm-slim

# ffmpeg + ffprobe for the compress/restore pipeline.
# tini reaps spawned FFmpeg children and forwards SIGTERM to the BullMQ worker.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      ca-certificates \
      tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Pin the package manager. Without this, Corepack resolves "latest" (pnpm 12),
# which turns unapproved dependency build scripts into a hard install failure.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

COPY package.json pnpm-lock.yaml* ./

# pnpm 9 runs dependency build scripts by default — protobufjs, msgpackr-extract,
# sharp and esbuild all compile/link without an approval step.
RUN pnpm install --no-frozen-lockfile

COPY . .

RUN rm -rf dist && pnpm exec tsc

ENV NODE_ENV=production
EXPOSE 3001

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]