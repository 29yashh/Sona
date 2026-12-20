# Sona

Personal music player with a shared music library, Spotify integration, playlists, and owner-managed appearance.

Source snapshot from revision c688ea5ff24fa6e05c900146c49886f40bf1507d. This export includes the starter tracks, artwork, fonts, tests and database migrations. The hosted database, uploaded audio, runtime secrets and personal browser data are separate.

## Run on your computer

Use Node.js 24 and npm. Open the extracted folder in VS Code and run these commands in its terminal.

```sh
npm test
npm run dev
```

Open http://127.0.0.1:4173/ for the player or http://127.0.0.1:4173/admin for the music dashboard. Stop the server with Ctrl+C. The project has no external npm dependencies.

The development server simulates an owner and uses temporary in-memory storage. Keep it on localhost. Restarting clears the simulated database and shared uploads. Browser-local imports use separate storage.

## Edit the app

- Player, navigation and library views live in client/app.js, client/player.js and client/style.css.
- Edit branding in client/index.html, client/manifest.webmanifest, client/app.js and client/art/.
- The owner dashboard uses client/manage.html and client/manage.js.
- Appearance settings live in client/appearance.js and client/appearance.css.
- Update client/sw.js and matching asset versions in client/index.html when changing cached files.
- The backend lives in worker/index.js. Add new SQL migrations under drizzle/ and update scripts/local.mjs for local testing.

## Hosting

Run `npm run build` to produce dist/client and dist/server/index.js. The full app requires a Worker with static assets, D1 binding DB and R2 binding BUCKET. Apply the SQL migrations in filename order. The owner check requires SONA_ADMIN_EMAIL in the hosting environment and trusted identity headers from the Sites authentication gateway. On other hosts replace that gateway with verified server-side authentication before exposing any admin endpoints. Never trust identity headers supplied by visitors.

The included .openai/hosting.json references the original site. Use your own project configuration for a separate deployment. Spotify login in client/spotify.js is configured for the existing production origin. For another host, use your own public Spotify client ID and register the matching /api/spotify/callback URL. Never add a client secret to client code.

Uploading to GitHub stores the source. It does not update the live site or set up automatic deployment. GitHub Pages alone cannot run the backend.
