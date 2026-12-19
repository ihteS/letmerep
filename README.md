# LetMeRep MVP foundation

This repository now contains an Android client scaffold, a NestJS API, and three SQL migrations. The [research blueprint](research/README.md) remains the product specification. The implemented slice covers identity, profile setup, private discovery settings, trainer requests, relationship creation, explicit permission changes, revocation, and logout. Workout and nutrition logging are next.

## Layout

- `apps/mobile` has Expo Router, Supabase sign-in, email verification, adult confirmation, profile setup, and a development build configuration for encrypted SQLite.
- `apps/api` has the REST API, token verification, migrations, and schema tests.
- `apps/api/migrations` holds the identity and relationship tables. Both trainer and client columns reference the same `app.users` table.

## Prerequisites

Use Node.js 22.13 or later, npm, PostgreSQL through a Supabase project, and an Android emulator or device with an Expo development build. A local Supabase stack also needs a Docker compatible container runtime. The mobile app cannot use Expo Go for SQLCipher.

Create a Supabase project with email confirmation enabled and an asymmetric JWT signing key. Obtain its URL and publishable key. Keep the PostgreSQL connection string on the API server only. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/mobile/.env.example` to `apps/mobile/.env`. Set the API's Supabase URL to the token issuer base URL. On an Android emulator, use `10.0.2.2` to reach services running on the host.

For a Supabase hosted project, use the direct database connection with TLS and set `PGSSL=true`. Do not place the database password in an `EXPO_PUBLIC_` variable. Configure a separate development project before using real data.

## Run

```text
npm install
npm run db:migrate
npm run dev:api
npm run dev:mobile
```

Run `npm run android -w @letmerep/mobile` to build the SQLCipher enabled development client. The first launch requires this native build. The SQLCipher plugin is installed, but a local owner database is not opened until the workout module is implemented.

## Current API

All routes have the `/v1` prefix. Supabase Auth handles sign-up, email confirmation, password login, and refresh in the mobile client. The API accepts only verified Supabase JWTs using the project's public JWKS.

|Route|Action|
|---|---|
|`GET /health`|Database health|
|`POST /me/bootstrap`|Create the single User record and register a verified session|
|`PUT /me/profile`, `GET /me/profile`|Complete and read profile|
|`GET /me/privacy`, `PATCH /me/privacy`|Read and change discovery settings|
|`POST /me/reauth`|Prove password again before enabling a trainer scope|
|`POST /me/logout`|Revoke the API session|
|`POST /trainer-requests`, `GET /trainer-requests`|Create and list invitations|
|`POST /trainer-requests/:id/accept`, `.../reject`, `DELETE /trainer-requests/:id`|Decide or cancel|
|`GET /trainer-relationships`, `GET /trainer-relationships/:id/permissions`|Inspect connections and scopes|
|`PATCH /trainer-relationships/:id/permissions`|Client changes scopes with `If-Match` policy version|
|`DELETE /trainer-relationships/:id/permissions/:scope`|Immediate client revocation|
|`DELETE /trainer-relationships/:id`|Either participant ends the link|
|`GET /trainer/clients`|Active reviewer roster|

Acceptance creates **zero grants**. Every permission belongs to one relationship. The client alone may enable or revoke it. The current API exposes no client health data, because logging and scoped progress reads have not been built.

## Checks

```text
npm run build:api
npm run typecheck -w @letmerep/mobile
npm run test:api
```

The schema test runs the migrations under embedded PostgreSQL. It checks the one-user graph, single active trainer per client, empty grants at acceptance, invalid scope rejection, and denial of direct access to the app schema for the Supabase `authenticated` role. Run the migrations and an HTTP auth test against a disposable Supabase project before inviting users.

## Immediate next implementation slice

Follow [the build order](research/18-build-first.md). Add a curated exercise and routine, encrypted local workout draft and sync, session history, and record repair. Then add measurements and scoring, nutrition snapshots, and friend comparisons. Before releasing coach progress reads, enforce the per-scope allowlist and policy version checks described in [the relationship design](research/11-relationships.md).

The project is a development foundation. It has not been connected to a live Supabase project or deployed. The API currently uses the migration database connection for application queries. Create a restricted runtime database role, transaction scoped ownership policy, incident logging, and production mail configuration before handling real fitness records.
