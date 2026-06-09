FROM node:20-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN apt-get update -y && \
    apt-get install -y --no-install-recommends openssl && \
    rm -rf /var/lib/apt/lists/*

RUN npm i -g pnpm@8.15.9

FROM base AS build
COPY . /usr/src/app
WORKDIR /usr/src/app

ENV PRISMA_SKIP_POSTINSTALL_GENERATE=true

RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --no-frozen-lockfile

RUN cd apps/server && PRISMA_SKIP_POSTINSTALL_GENERATE= pnpm exec prisma generate

RUN pnpm run -r build

RUN pnpm deploy --filter=server --prod /qzweread-rss
RUN pnpm deploy --filter=server --prod /qzweread-rss-sqlite

RUN cd /qzweread-rss && PRISMA_SKIP_POSTINSTALL_GENERATE= pnpm exec prisma generate

RUN cd /qzweread-rss-sqlite && \
    rm -rf ./prisma && \
    mv prisma-sqlite prisma && \
    PRISMA_SKIP_POSTINSTALL_GENERATE= pnpm exec prisma generate

FROM base AS qzweread-rss-sqlite
COPY --from=build /qzweread-rss-sqlite /qzweread-rss

WORKDIR /qzweread-rss

EXPOSE 4001

ENV NODE_ENV=production
ENV HOST="0.0.0.0"
ENV SERVER_ORIGIN_URL=""
ENV MAX_REQUEST_PER_MINUTE=60
ENV AUTH_CODE=""
ENV DATABASE_URL="file:/data/qzweread-rss.db"
ENV DATABASE_TYPE="sqlite"

RUN mkdir -p /data
RUN chmod +x ./docker-bootstrap.sh

CMD ["./docker-bootstrap.sh"]


FROM base AS qzweread-rss
COPY --from=build /qzweread-rss /qzweread-rss

WORKDIR /qzweread-rss

# Verify deployed files
RUN echo "BUILD TIME: $(date)" && \
    echo "dist exists:" && ls dist/ | head -5 && \
    echo "client exists:" && ls client/ | head -5 && \
    echo "---"

EXPOSE 4001

ENV NODE_ENV=production
ENV HOST="0.0.0.0"
ENV SERVER_ORIGIN_URL=""
ENV MAX_REQUEST_PER_MINUTE=60
ENV AUTH_CODE=""
ENV DATABASE_URL=""

RUN chmod +x ./docker-bootstrap.sh

CMD ["./docker-bootstrap.sh"]
