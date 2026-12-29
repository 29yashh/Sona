# Sona UX, catalogue and discovery upgrade

Implemented against saved site version 39. Existing public audience, storage bindings, audio objects, authentication and playback systems are preserved.

## Root causes

- Artist indexing split every performer string into public pages, including secondary credits.
- Album containers had no release classification; a container was counted as an album even when it held a single.
- Recommendations used device-local counts without an authenticated account profile or daily cache.
- Fixed menu coordinates did not adapt to mobile bottom navigation. Floating presets reserved inconsistent player space.
- Artist artwork had custom uploads but no verified provider identity, provenance or sync controls.

## Implemented

- Primary-artist directory, with original performer credits retained. Shared catalogue responses supply primary artist, secondary roles and ambiguity status.
- Reviewed bulk organisation resolves one primary profile and retains the full credit string. New combined artist profiles require correction instead of creating another compound identity.
- Separate release classifications: album, single, EP, soundtrack, compilation, live, deluxe, remaster and unknown. Artist album counts and album cards use the same explicit album filter. Unknown releases remain visible under Other releases.
- Admin dry-run report for compound artist strings, unclassified releases and possible duplicate entity groups. No names are blacklisted or automatically deleted.
- Persistent before-edit snapshots for relationship/name/credit/classification edits, album moves and artist merges. Single-item rollback checks revisions and refuses later edits or media replacements. Existing credit reviews remain versioned and resettable. Restore a merged artist before restoring its children.
- Authenticated, opt-in account recommendation preferences and events. Tracking starts only after enabling personalization. Disable clears discovery listening records and recommendation cache; library preferences remain.
- Deterministic daily recommendations from real published catalogue songs, plays, listening duration, skips, favourites, follows and optional genres. Ranking suppresses hidden/repeatedly skipped songs and mixes artists. Significant play/skip changes invalidate the daily cache. Unavailable/deleted catalogue entries invalidate cache fingerprints.
- Account-only refresh, admin cache refresh, daily refresh on next visit and regular foreground checks. No separate scheduled task was created.
- Swipeable catalogue banner carousel, keyboard controls, pause-on-touch/focus, manual rotation toggle, reduced motion, artwork fallback and account-specific recommendation sections.
- Mobile floating player spacing, safe-area left/right gutters, bottom navigation reservation, mobile options sheet, focus trapping, route dismissal, and safer update-notice positioning.
- Verified Wikidata-to-Wikimedia Commons portrait adapter with restricted hostnames, supported licence checks, creator/source attribution, one-hour provider caching, mapping confirmation and lock/unlock controls. Custom uploaded portraits always take priority. One stale, previously verified mapping refreshes per admin visit; manual batches cover up to ten artists.

## Files

Added: client/discovery.js, client/discovery.css, client/catalogue-tools.js, worker/discovery.js, worker/artwork.js, drizzle/0015_discovery.sql, tests/discovery.test.mjs.

Updated: client/app.js, credits.js, insets.css, index.html, manage.html, manage.js, organise.js, sw.js; worker/index.js; scripts/build.mjs, local.mjs; affected existing regression tests.

## Database and endpoints

Additive migration 0015 adds music.releaseType and music.creditText plus discovery_preferences, discovery_events, discovery_cache, catalogue_snapshots and artist_artwork. It adds indexes for account listening and catalogue relationships. No destructive migration, audio rewrite, catalogue reset or automatic merge is included.

- GET/POST /api/discovery: account recommendations, preferences, events and refresh.
- GET/POST /api/studio/catalogue: owner-only dry run, snapshot listing and revision-safe rollback.
- GET/POST /api/studio/artwork: owner-only verified identity mapping, sync and locks.
- POST /api/studio/discovery-refresh: owner-only daily-cache invalidation.
- Existing music APIs add release types, performer credits and provider portrait attribution.
- Existing studio backup includes catalogue snapshots.

No new secret is required. Existing DB, BUCKET and admin identity configuration remain required. Wikidata and Wikimedia Commons must be reachable by the hosted worker for portrait lookup. Source documentation: https://www.wikidata.org/wiki/Wikidata:Data_access and https://www.mediawiki.org/wiki/API:Imageinfo.

## Admin setup

1. In Sona Studio → More → Catalogue repair, inspect the dry run.
2. Use Sona Intelligence to approve legacy performer credits and release relationships. Use Music → Albums → Edit → Release type for classification.
3. In More → Artist artwork, enter and verify the actual recording artist's Wikidata Q-ID, then sync. Preserve custom uploads for artist banners or missing portraits.
4. Each listener enables personalization at Settings → Personalized recommendations and privacy.
5. Existing shared music and permission requirements are unchanged. Playlist metadata imports do not acquire audio rights.

## Validation and limits

The full Node suite passes: 62 tests, including account isolation, preferences, stable/diverse ranking, hidden/skipped songs, metadata classification, before-edit snapshots, conflict-safe rollback, source-host restrictions and existing authentication/playback/upload regressions. Production build passes. Browser checks verified the catalogue report and discovery settings against the local backend.

Real Android hardware, cutouts, three-button/gesture navigation and Android notification behavior were not exercised; these need device QA. The local browser fixture database is empty and is never packaged, so live catalogue carousel behavior remains to be checked with the owner's existing songs after deployment.

This is not a claim that all requirements in the large brief are complete. Remaining limits:

- Legacy first-credit selection is a candidate, not proof of the true recording artist. The review queue and admin corrections remain necessary. Actor/composer ambiguities cannot be reliably solved from a filename alone.
- No acoustic fingerprint provider, automatic cross-provider identity verification, complete release-ID/UPC/disc-number catalogue reconciliation, or universal ingestion job queue was introduced.
- Spotify/Apple/YouTube imports retain their existing integrations; the upload pipeline changes do not create missing provider credentials or new licensed playback integrations.
- Artist banners remain custom uploads. Portraits require verified entity mapping and suitable licensed source images; they are not guaranteed to match Spotify or be available for every artist.
- No unattended artwork scheduler was provisioned. Artwork refresh uses admin visits and manual sync; daily recommendations use a foreground fallback.
- Recommendations currently use genres, artist preference and engagement. Language/mood inference, semantic similar-artist modelling and regional trending statistics were not fabricated or added.
- Host-owned update-notice behavior is not replaced; positioning is adjusted. Native Android source was not changed.
- No production repair has been automatically applied. Invalid-profile, repaired-album and duplicate counts must come from the owner's live dry-run report; zero is not assumed.

## Build and deployment

Run npm test and npm run build. The build packages client assets and the modular Worker under dist with the existing Sites hosting manifest. Publish through the same Sites project, retaining its public audience. Review migrations and the report when deploying outside Sites; no Android signing or GitHub workflow files are modified here.
