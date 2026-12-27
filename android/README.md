# Sona Android

This Android Studio project opens the live Sona web player in Android System WebView. It adds sharing to the existing song and lyrics card editor. The music library and backend stay on Sona. The project contains no songs, account credentials or server backup. It needs an internet connection and its browser storage is separate from Chrome. Reinstalling can remove device-only imports. Spotify sign-in, background playback, native video fullscreen and offline parity are outside this sharing build.

## Configure

1. Open gradle.properties. Put your numeric Meta application ID after SONA_META_APP_ID= and your Snap Creative Kit client ID after SONA_SNAP_CLIENT_ID=. These are public identifiers. Never paste access tokens, app secrets or a Spotify client ID.
2. Register your Android app with the respective providers. Package name is in.sonaplayer.android and the launcher is in.sonaplayer.android.MainActivity. Enable Creative Kit on the Snap project. Check account/test-user permissions, signing details and any review needed before distribution. A developer build may be restricted to test accounts.
3. See [Meta Stories](https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/) and [Snap Creative Kit](https://github.com/Snapchat/creative-kit#android).

Without the Meta ID, Instagram Stories opens Android's chooser. Without the Snap ID, Snapchat receives a standard Android image share if supported. A missing app or unsupported intent falls back to the chooser. If a target accepts a request but rejects it internally, use Save PNG. Neither app reports successful publication to Sona. Users choose their audience and confirm posting themselves.

## Build on Windows

Install Android Studio with Android SDK 35 and Build Tools 35.0.0. Use JDK 17 and Gradle 8.9. If needed install [Gradle 8.9](https://services.gradle.org/distributions/gradle-8.9-bin.zip) and add its bin directory to PATH. This source archive does not bundle a Gradle wrapper binary.

From the folder containing settings.gradle, with ANDROID_HOME set to the installed SDK, run in PowerShell

    gradle wrapper --gradle-version 8.9
    .\gradlew.bat :app:assembleDebug

Alternatively open that folder in Android Studio, select local Gradle 8.9 or the generated wrapper, sync, then Run on a connected phone. Output is app/build/outputs/apk/debug/app-debug.apk. A debug build is for testing only. Keep a stable signing key for release updates.

For a cloud build, a workflow for main branch pushes and manual runs is included. Place the project contents at the root of a separate private repository, including .github. Run Actions → Build Sona debug APK → Run workflow. Download the Sona-debug artifact after a successful build. The runner's debug signing key can change between runs. 

## Test on an Android 8+ phone

- Update Android System WebView, Instagram and Snapchat. Sign in to the destination apps.
- Open Sona, choose a song, open Now Playing → Share. Try both Song and Lyrics, select a few lines and a background.
- Instagram Stories should open the image composer with the card. Snapchat should show the card in Preview when configured. Back out without posting during testing.
- Test More apps and Save PNG. Check that changing selected lines changes the exported image and a card with no selected lines cannot be sent.
- Test missing target apps and blank IDs. Android may offer different destinations by installed app version.

## Implementation

Only the exact HTTPS player origin gets the message bridge. Main-frame PNG messages are bounded and dimensions checked before a temporary file is shared via a read-only content URI. Cached cards over a day old are removed on the next export. The app does not upload images to its own server. The native controls rely on the version 16 card dialog, canvas and button IDs. If the hosted page changes, review app/src/main/assets/social.js. The standard browser website stays unchanged.

Source checks cover bridge behaviour with mocked browser APIs. No Android build or device test was run in the authoring environment.

## Live updates

Launch loads the hosted Sona URL. The player refreshes the shared catalogue while online. For web releases, change the site service worker cache version and version changed assets. The app checks for worker updates on launch, on return to the player and every five minutes while visible. Tap the update notice when ready to reload. Unpublished source changes, Android permissions, app branding and native bridge changes require separate deployment or APK updates.

## Automated builds in this repository

The root workflow **Build Sona Android APK** runs on main branch Android changes and manual dispatch. Download its APK artifact from Actions. Without signing secrets it produces a test-only APK; it may not update an existing installation. Do not uninstall to work around signature mismatches.

For signed updates, use the original APK's keystore and add the following repository Actions secrets in Settings → Secrets and variables → Actions: `SONA_SIGNING_KEYSTORE_BASE64` (base64-encoded keystore), `SONA_SIGNING_STORE_PASSWORD`, `SONA_SIGNING_KEY_ALIAS`, and `SONA_SIGNING_KEY_PASSWORD`. Never commit these values. The workflow verifies APK signatures; compare the printed SHA-256 certificate fingerprint with the installed APK's signing certificate before distributing any update. Keep versionCode increasing for each distributed update. Signed artifacts are debug builds for the existing direct-install workflow, not Play Store releases.
