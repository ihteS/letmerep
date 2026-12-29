# LetMeRep MVP foundation

This repository contains an Android client, a NestJS API, and six SQL migrations. The [research blueprint](research/README.md) describes the wider product. The app currently supports authentication, profile setup, private discovery settings, trainer relationships, and an owner-only workout log with offline drafts and reusable routines.

## Layout

- `apps/mobile` has Expo Router, Supabase sign-in, email verification, profile setup, and an encrypted local workout draft.
- `apps/api` has the REST API, token verification, migrations, and schema tests.
- `apps/api/migrations` holds the identity and relationship tables. Both trainer and client columns reference the same `app.users` table.

## Prerequisites

Use Node.js 22.13 or later, npm, PostgreSQL through a Supabase project, and an Android emulator or device with an Expo development build. A local Supabase stack also needs a Docker compatible container runtime. The mobile app cannot use Expo Go for SQLCipher.

For development, use [Supabase Free](https://supabase.com/pricing) or a local Supabase stack, run the NestJS API on your computer, and build Android locally with Expo's open-source tools. No paid service is required by this implementation. Supabase Free has a database limit, pauses inactive projects, and does not include automatic backups; keep development data disposable. [Expo Services Free](https://expo.dev/pricing) is optional for cloud builds and has monthly quotas. The paid hosting and mail providers in the research blueprint are future planning options, not prerequisites for this app.

Create a Supabase project with email confirmation enabled and an asymmetric JWT signing key. Obtain its URL and publishable key. Keep the PostgreSQL connection string on the API server only. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/mobile/.env.example` to `apps/mobile/.env`. Set the API's Supabase URL to the token issuer base URL. On an Android emulator, use `10.0.2.2` to reach services running on the host.

For hosted Supabase, use a direct database connection or the session pooler on port 5432 and set `PGSSL=true`. The API and migrations verify the database hostname and certificate using the [Supabase CA](apps/api/certs/prod-ca-2021.crt). Include the `certs` directory alongside `dist` when packaging the API. When Supabase rotates its CA, obtain the replacement from [Database Settings](https://supabase.com/docs/guides/platform/ssl-enforcement). Keep the database password out of `EXPO_PUBLIC_` variables.

## Run

```text
npm install
npm run db:migrate
npm run dev:api
npm run dev:mobile
```

Build the SQLCipher enabled development client with `npm run android -w @letmerep/mobile`, or use `scripts/build-android-vm.ps1` on this Windows PC. The first launch requires this native build. The app generates a separate SQLCipher key for each signed-in user and keeps the key in SecureStore. Drafts are stored in that user's encrypted SQLite database. Configure the [email callback and optional code](docs/android-vm-setup.md#email-confirmation-and-password-recovery) before testing. New users enter a display name during profile setup.

On Windows, see the [Android VM setup](docs/android-vm-setup.md). This PC has the free Android Emulator configured; use `scripts/build-android-vm.ps1` to build and install the development app from a short-path copy.

## Training

Open **Workout** and choose from 16 strength exercises. Enter kilograms and reps, then tap the checkmark to complete a set and start a 90-second rest. Tap again to unlock the row. Only checked sets count toward volume and history. Workouts support up to 20 exercise entries and 30 sets per entry.

**Save as routine** stores the exercises and targets on this device. Reuse a name to update a routine. **History** shows recent workouts and lets you repeat them with every set unchecked. A new workout has its own start time and ID.

The encrypted database is separate for each account. Finishing moves the workout into a persistent queue so another workout can start offline. The app retries on launch, on return to the foreground, and after finishing. **Retry sync** runs it manually. The catalogue and the latest 100 history summaries refresh online. Workouts completed here and previously opened details are available offline. Routines stay on this device.

## Current API

All routes have the `/v1` prefix. Supabase Auth handles sign-up, email confirmation, password login, and refresh in the mobile client. The API accepts only verified Supabase JWTs using the project's public JWKS.

|Route|Action|
|---|---|
|`GET /health`|Database health|
|`POST /me/session`|Register or resume a verified session and report whether profile setup is needed|
|`POST /me/bootstrap`|Compatibility route for older app builds|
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
|`GET /workouts/exercises`|Curated exercise variations|
|`POST /workouts/sync`|Save a completed or voided workout revision with a stable operation ID|
|`GET /workouts`, `GET /workouts/:id`|Owner-only workout history and detail|

Acceptance creates **zero grants**. Every permission belongs to one relationship. The client alone may enable or revoke it. Workout history is visible only to its owner; trainer workout reads are not implemented.

## Checks

```text
npm run build:api
npm run typecheck -w @letmerep/mobile
npm run test:api
```

The schema test runs the migrations under embedded PostgreSQL. It checks the relationship constraints, workout revision structure, and denial of direct access to the app schema for the Supabase `authenticated` role. Follow the [Android VM guide](docs/android-vm-setup.md) to test email confirmation, encrypted draft recovery and sync against a development project.

## Immediate next implementation slice

Follow [the build order](research/18-build-first.md). Add corrections to completed workouts, record repair, routine sync, and a two-device conflict flow. Then add measurements and scoring, nutrition snapshots, and friend comparisons. Before releasing coach progress reads, enforce the per-scope allowlist and policy version checks described in [the relationship design](research/11-relationships.md).

The development API runs locally against a hosted Supabase project. It currently uses the migration database connection for application queries. Create a restricted runtime database role, transaction scoped ownership policy, incident logging, and production mail configuration before handling real fitness records.
