# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS ffmpeg-build

ARG FFMPEG_VERSION=7.0.2
ARG WITH_PLACEBO=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential pkg-config nasm yasm git ca-certificates curl xz-utils \
      libsvtav1enc-dev libvpx-dev libopus-dev libaom-dev libwebp-dev \
      libvmaf-dev libplacebo-dev libvulkan-dev liblcms2-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
RUN curl -fsSL "https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz" | tar xJ

WORKDIR /src/ffmpeg-${FFMPEG_VERSION}
RUN PLACEBO=$( [ "$WITH_PLACEBO" = "1" ] && pkg-config --exists libplacebo && echo "--enable-libplacebo --enable-vulkan" || echo "" ) && \
    ./configure \
      --prefix=/opt/ffmpeg \
      --disable-gpl --disable-nonfree \
      --disable-doc --disable-debug --disable-ffplay \
      --enable-libsvtav1 --enable-libvpx --enable-libopus \
      --enable-libaom --enable-libwebp --enable-libvmaf \
      $PLACEBO && \
    make -j"$(nproc)" && make install

FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates tini \
      libsvtav1enc1 libvpx7 libopus0 libaom3 libwebp7 \
      libvmaf1 libplacebo208 libvulkan1 liblcms2-2 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ffmpeg-build /opt/ffmpeg /opt/ffmpeg
ENV PATH="/opt/ffmpeg/bin:${PATH}" \
    LD_LIBRARY_PATH="/opt/ffmpeg/lib:${LD_LIBRARY_PATH}"

RUN ffmpeg -hide_banner -version && \
    ffmpeg -hide_banner -filters 2>/dev/null | grep -E "libvmaf|libplacebo|cas" || true

WORKDIR /app

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --no-frozen-lockfile

COPY . .
RUN rm -rf dist && pnpm exec tsc

ENV NODE_ENV=production
EXPOSE 3001

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]