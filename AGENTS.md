# Repository Guidelines

## Project Structure & Module Organization

This repository is a pnpm workspace with two TypeScript applications:

- `apps/server/`: NestJS API, tRPC routes, feed services, and Prisma integration.
- `apps/server/src/**/*.spec.ts`: server unit tests; `apps/server/test/` contains end-to-end tests.
- `apps/server/prisma/`: MySQL schema and migrations. `prisma-sqlite/` is the SQLite variant.
- `apps/web/`: React/Vite frontend. Pages live in `src/pages/`, shared UI in `src/components/`, and providers/utilities in their named folders.
- `assets/`: screenshots, logo, and deployment examples.

Root Docker Compose files cover production, development, and SQLite deployments.

## Build, Test, and Development Commands

Use Node.js 20+ and pnpm 8.6+.

- `pnpm install`: install all workspace dependencies and generate the Prisma client.
- `pnpm dev`: run the server and web development processes in parallel.
- `pnpm build:server` / `pnpm build:web`: build one application.
- `pnpm run -r build`: build every workspace package.
- `pnpm --filter server test`: run NestJS unit tests.
- `pnpm --filter server test:e2e`: run server end-to-end tests.
- `pnpm --filter server test:cov`: generate Jest coverage under `apps/server/coverage/`.
- `pnpm --filter web lint`: lint the frontend.
- `pnpm fmt.check`: verify Prettier formatting; use `pnpm fmt` to apply it.

Copy each app's `.env.local.example` to `.env` before local development. The default URLs are `http://localhost:5173` and `http://localhost:4001`.

## Coding Style & Naming Conventions

Prettier enforces two-space indentation, single quotes, and trailing commas. Use TypeScript throughout. Follow NestJS suffixes such as `*.controller.ts`, `*.service.ts`, and `*.module.ts`; React components use PascalCase filenames, while page folders and utilities use lowercase names. Prefer the configured `@server/*` and `@web/*` path aliases when appropriate.

## Testing Guidelines

Jest and `ts-jest` power server tests. Name unit tests `*.spec.ts` beside their source and end-to-end tests `*.e2e-spec.ts` in `apps/server/test/`. Add focused tests for service, controller, feed-generation, and persistence changes. The web app currently has no automated test script, so at minimum run its lint and build commands for frontend changes.

## Commit & Pull Request Guidelines

Recent history generally uses concise Conventional Commit prefixes (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`), with occasional `Release version X.Y.Z` commits. Keep commits focused and reference issues where relevant, for example `fix: handle expired cookie #321`.

Pull requests should explain behavior changes, configuration or migration impact, and verification performed. Link related issues and include screenshots for visible UI changes. Never commit real cookies, auth codes, database URLs, or populated `.env` files.
