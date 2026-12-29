# Android VM setup for LetMeRep

## Choice

Use the official Android Emulator in Android Studio. It is a local Android VM, works with Expo development builds, and costs nothing to run on this PC. SQLCipher needs a native development build; Expo Go cannot test it. [Android emulator guide](https://developer.android.com/studio/run/emulator), [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Expo SQLite SQLCipher guide](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/).

Genymotion Desktop has a free personal-use edition, but that edition excludes the newest Android version and cannot be used for business testing. [Genymotion limits](https://support.genymotion.com/hc/en-us/articles/24478777837597-Is-Genymotion-free). A separate Android-x86 VM in VirtualBox adds another hypervisor and has less direct support for Expo's Android build workflow. Android documents possible conflicts between VM acceleration and other virtualization software. [Android acceleration guide](https://developer.android.com/studio/run/emulator-acceleration).

## Installed and checked on this PC

- Windows 11 Home, Intel Core i7-14650HX, 16 GB RAM, and over 370 GB of free disk space at setup time.
- Android Studio 2026.2.3.7 and Android SDK command-line tools 22.0.
- Android Emulator, platform tools, Android 16 (API 36) x86_64 Google APIs image, and build tools. Gradle also installed API 37 build tools, NDK 27.1.12297006, and CMake 3.22.1.
- Virtual device `LetMeRep_API_36` uses a Pixel 5 profile and 2 GB of VM RAM. It booted successfully: `adb` reported API 36, x86_64, and `sys.boot_completed=1`.
- The emulator acceleration check reported WHPX installed and usable. No BIOS or Windows feature change was needed.

## Build and launch

The native Android development app was built from a physical short-path copy at `C:\lmr` and installed on the emulator. Building from the original checkout under the Windows user profile fails in CMake because the path contains a space. The [build helper](../scripts/build-android-vm.ps1) copies source to `C:\lmr`, maps the SDK to `S:`, regenerates native files when app configuration changes, and builds and installs the app. It retains the debug signing key across prebuilds so an update does not discard emulator app data.

Start `LetMeRep_API_36` in Android Studio Device Manager. Then, from the original checkout in PowerShell, run:

```powershell
.\scripts\build-android-vm.ps1
```

The helper leaves generated files in `C:\lmr` and excludes local `.env` files. It recreates the `S:` mapping when needed after a reboot. The [Expo config plugin](../apps/mobile/plugins/withSqlcipherOpenSSL.js) packages SQLCipher's required `libcrypto.so` in the APK.

After installing the development app, start Metro from the original repository root so Expo loads the mobile environment and watches your edits.

```powershell
Set-Location apps\mobile
npx expo start --dev-client --localhost
```

Open LetMeRep in the emulator. If Metro cannot connect after a reboot, run `S:\platform-tools\adb.exe reverse tcp:8081 tcp:8081` and reopen the app.

## Test the interface without Supabase

In the development build, select **Try a demo workout** on the sign-in screen. The button also appears if session recovery takes more than two seconds. Use synthetic test data only. Anyone using this development build can reopen the demo.

The demo uses a separate encrypted database on the VM. It keeps drafts, routines and finished workouts across app restarts. **Exit demo** returns to the normal account flow. Demo workouts never sync or transfer to an account. The demo is unavailable in production builds.

1. Choose **Add exercise** and search for `press bench`. Select Barbell bench press. Enter 62.5 kg, press Next, enter 8 reps and check the set. Check for 500 kg lifted and a 90-second rest.
2. Add a second set and leave it unchecked. Add exercises, save a routine, then return to Workout. Restart the app and reopen the demo to check the draft and remaining rest time.
3. Finish the workout and confirm the unchecked set is omitted. Compare **Repeat workout** in History with **Start routine** in Routines. The routine keeps all targets, while the repeat keeps only completed sets. Both start unchecked.

## Backend needed for signed-in testing

For a hosted [Supabase Free](https://supabase.com/pricing) development project, use the project's Connect panel. The example addresses on port 54321 require a Supabase stack running locally. Keep the database password in the API environment file only.

- In `apps/mobile/.env`, set `EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_API_URL=http://10.0.2.2:3001/v1`.
- In `apps/api/.env`, use the same URL and publishable key for `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Set `PORT=3001`, `PGSSL=true` and `SUPABASE_JWT_AUDIENCE=authenticated`. Set `DATABASE_URL` to the [PostgreSQL connection URI](https://supabase.com/docs/guides/database/connecting-to-postgres) with the actual URL-encoded database password. Use a direct connection or the session pooler for IPv4.

From the repository root, run `npm run db:migrate` on the development project, then `npm run dev:api`. Check `http://localhost:3001/v1/health` for a successful response. Restart Metro after changing the mobile environment.

## Email confirmation and password recovery

1. In the Supabase dashboard, open **Authentication → URL Configuration → Redirect URLs** and add `letmerep://auth/callback`. Save the change before requesting a new email. Supabase falls back to the Site URL when the redirect is missing from the [allow list](https://supabase.com/docs/guides/auth/redirect-urls). A browser that opens localhost after confirming can therefore show an error even if confirmation succeeded.
2. Keep email confirmation enabled. In **Authentication → Email Templates**, use the standard `{{ .ConfirmationURL }}` link for signup and reset. For a VM where email is read on another device, include `{{ .Token }}` as a numeric alternative in both templates. See [email template variables](https://supabase.com/docs/guides/auth/auth-email-templates). With the [built-in mail service](https://supabase.com/docs/guides/auth/auth-smtp), use a project team address and avoid repeated sends.
3. Open links on the device that requested them. If you confirm signup in a PC browser, return to the VM and tap **I’ve confirmed my email**. If the app restarted, sign in normally. For password reset, open the link on the requesting device or enter the code from the reset email on that device.
4. New users enter a display name. Display names can be shared by multiple users. Returning users with a completed profile go directly to workouts.

## Offline workout check

1. Use a test profile and open Workout online once to cache the exercise catalogue. Keep Metro reachable while simulating an API outage.
2. Add three exercises, check a set at 62.5 kg, and leave one target unchecked. Save a named routine and finish offline. Confirm that the unchecked target is excluded.
3. Start the routine and verify all targets are unchecked. Complete a second workout offline. Restart the app and check that both workouts are pending.
4. Restore API access and tap **Retry sync**. Check that History contains each workout once. Open the first entry and repeat it. Confirm the original weights and exercise order, with no sets marked complete.
