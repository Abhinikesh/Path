# ADR 0001: Brand-Agnostic Internals and Decoupled Versioned API

- **Status:** Accepted
- **Date:** 2026-12-31

## Context
The product working name (`PathPilot`) may change prior to launch. In addition, the platform must support both a React web SPA and a future native **Kotlin + Jetpack Compose** Android application without duplicating domain rules.

## Decision
1. Centralize brand identity strictly in `frontend/src/config/brand.ts` (`VITE_APP_NAME`) and `backend/app/core/config.py` (`APP_NAME`). Database schemas, API routes (`/api/v1/*`), TypeScript types, and CSS custom properties remain domain-neutral.
2. Keep frontend and backend fully decoupled via versioned REST JSON + SSE endpoints. Export `contracts/openapi.json` and `contracts/roadmap_schema.v1.json` as the single source of truth for web and mobile DTO generation.
3. Return RFC 7807 `ProblemDetails` JSON on all API errors so clients share one predictable error-handling contract.

## Consequences
- Renaming the product is a config-only change.
- Android and web clients consume identical auth (Supabase Bearer JWT), pagination (`CursorPage`), and schema contracts.
