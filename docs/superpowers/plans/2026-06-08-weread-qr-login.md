# WeRead QR Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace manual F12 cookie copy with a service-owned WeRead QR-login flow that stores `wr_vid` and `wr_skey` automatically.

**Architecture:** Add a small WeRead client layer that can call private WeRead web APIs while preserving cookies, then add a QR auth service around `/api/auth/getLoginUid` and `/api/auth/getLoginInfo`. The frontend account page will show the QR code generated from `https://weread.qq.com/web/confirm?uid=<uid>`, poll the backend, and refresh the account list after login succeeds.

**Tech Stack:** NestJS, tRPC, Axios, Prisma, React, NextUI, Jest.

---

### Phase 1: Shared WeRead Utilities

**Files:**
- Create: `apps/server/src/trpc/weread-cookie.util.ts`
- Test: `apps/server/src/trpc/weread-cookie.util.spec.ts`

- [ ] Add a cookie parser/merger that preserves existing cookies and overlays `Set-Cookie` values.
- [ ] Add helpers to derive `wr_vid` and display names from a final cookie string.
- [ ] Reuse this utility from cookie keep-alive later so login, keep-alive, and business requests merge cookies consistently.

### Phase 2: QR Login Service

**Files:**
- Create: `apps/server/src/trpc/weread-auth.service.ts`
- Test: `apps/server/src/trpc/weread-auth.service.spec.ts`
- Modify: `apps/server/src/trpc/trpc.module.ts`

- [ ] Implement `createLoginSession()` by calling `GET https://weread.qq.com/api/auth/getLoginUid`.
- [ ] Store `{ uid, createdAt, cookie }` in an in-memory map with a short TTL.
- [ ] Return `{ sessionId, uid, qrUrl, expiresAt }`, where `qrUrl` is `https://weread.qq.com/web/confirm?uid=<uid>`.
- [ ] Implement `pollLoginSession(sessionId, otp?)` by long-polling `GET /api/auth/getLoginInfo?uid=<uid>&otp=<otp>`.
- [ ] Map WeRead responses to stable statuses: `waiting`, `need_otp`, `expired`, `failed`, `success`.
- [ ] On success, build `wr_vid=<webLoginVid>; wr_skey=<accessToken>` plus any captured `Set-Cookie`, validate with `/web/shelf/sync`, then upsert the account.

### Phase 3: tRPC Endpoints

**Files:**
- Modify: `apps/server/src/trpc/trpc.router.ts`

- [ ] Add `account.createWereadLoginSession`.
- [ ] Add `account.pollWereadLoginSession`.
- [ ] Keep manual cookie add/validate as fallback.
- [ ] Return account metadata on success without exposing the raw cookie.

### Phase 4: Frontend Account Flow

**Files:**
- Modify: `apps/web/src/pages/accounts/index.tsx`

- [ ] Replace the default add-account modal content with QR login.
- [ ] Render a QR code using the existing WeRead QR URL. To avoid adding dependencies, use `https://api.qrserver.com/v1/create-qr-code/?size=172x172&data=<encoded qrUrl>` for the first implementation, with the raw link as fallback.
- [ ] Poll every 2 seconds until success/expired/error.
- [ ] Keep “手动粘贴 Cookie” as a secondary fallback panel.

### Phase 5: Verification

**Commands:**
- `pnpm --filter server test -- weread-cookie.util.spec.ts`
- `pnpm --filter server test -- weread-auth.service.spec.ts`
- `pnpm --filter server build`
- `pnpm --filter web build`

If dependency installation is blocked by network or lockfile incompatibility, report that clearly and include static verification performed.

### Follow-Up Phase: URL to MP_WXS Resolver

After QR login is stable:
- Add article URL normalization for `/s/<id>` and `/s?__biz=...`.
- Add `searchWereadMpCandidates()` using WeRead search endpoints.
- Validate candidates via `/web/mp/articles`.
- Remove `PLATFORM_URL` as the primary path.
