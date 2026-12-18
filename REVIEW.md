# StudyTube 1.4.0 release notes

## Robot Workshop

- Build a separate robot for each course. Every part is independent of the course subject.
- Mix items on the two arms. The seven weapon designs have built-in and held variants. Stickers and hand-drawn logos turn with the model.
- Earn 25 coins on the first completion of a lesson. The default countdown is five seconds. Opening the workshop suspends automatic playback until you tap **Play next**.
- The first time a course is completed, the finished robot joins the local museum. Change its name and use **Photo** to save your preferred viewing angle. Back up the library to transfer the collection.
- The renderer runs locally using the browser canvas. The Android preview uses the separate package `com.studytube.app.workshop`. The release workflow retains the original app ID.

## Earlier changes in StudyTube 1.3.4

## Short breaks between course lessons

- An ordered course can play through automatically. Finishing a lesson starts one short break. Three optional stars light the island. The countdown also works without tapping. The five scenes reflect the current position in the course. Neither how many stars you collect nor your Story mode progress affects which lessons you can open.
- Use **Play next now** for an immediate change or **Stay here** to cancel. The playback preference also supports immediate advance with no game, and manual progression.
- Browser checks use a local media file, simulated YouTube API events and a compatibility iframe fixture. Real YouTube streaming and autoplay on a physical Android device still depend on browser policy and network access.

## Earlier changes in StudyTube 1.3.3

## Adding channels from the standalone file

- If feed services cannot identify a handle, StudyTube checks the creator’s public channel page. It verifies the channel identity, reads the selected Videos tab and excludes recommendations from other tabs. For updates, the app can also read the channel’s uploads playlist.
- The downloaded HTML includes a shortcut for ልሳነ ሱራፊ / Lisane Surafi. Its 100 saved video links match the order of the channel’s public uploads on 18 December 2026. Videos without a published date keep their order and display no estimated date. Following the channel is optional.
- A Chromium test opened the downloaded file at 360 × 740, added the channel via a shared YouTube link, checked a live feed update, reloaded the file and opened the first title in the player. The tests also checked the shortcut offline and the shared link with network requests blocked. All 100 entries and a Watch Later selection survived reloading in each case. These checks did not exercise streaming or a physical Android phone.
- Separate live checks without the saved list retrieved 30 videos from the channel page. The automated tests cover unavailable feed readers, incorrect creator metadata, home tab recommendations and the order of saved links.

## Earlier changes in StudyTube 1.3.2

## Mobile video and keyboard

Portrait playback occupies the full phone width. While writing, the app measures the visible screen and makes room for the editor and its toolbar. On wide screens, the editor sits beside the picture. Focus mode can enlarge landscape video and has a shortcut back to writing. The player stays mounted when the layout changes.

The local browser checks resize a mobile viewport and simulate a keyboard covering part of the page. They cover editing, rotation, focus mode, timestamps and playback continuity. A physical phone and its keyboard were not used.

## Playlists in a downloaded HTML file

- Paste a public link or use the optional saved playlist. The app previews lessons before creating a course. **Advanced** holds the optional Google key field. Extra pages are requested automatically when a key is provided.
- Public lookups use indexed playlist links from Jina Reader and an RSS2JSON feed. The importer checks source IDs, preserves order, excludes unrelated links and marks partial results. The previous general-purpose playlist relays are no longer used for this feature.
- Live file tests in Chromium with a 360 by 740 mobile viewport matched the source order of nine Proko videos, twelve 3Blue1Brown videos and 47 CrashCourse videos. Reopening the Proko course and checking for new lessons avoided duplicates. The first lesson opened in the existing player. Streaming and a physical phone were outside these checks.
- The saved shortcut works with no network. Public feed fallback, simultaneous outages, a capped feed and a mismatched playlist were tested separately. The optional Google API pagination test used synthetic responses.

## Earlier changes in StudyTube 1.3.1

## Channel loading in a downloaded HTML file

- Public channel requests now use RSS2JSON and Feedly with timeouts, a second route and checks for the expected channel. An individual upload opens in the existing player.
- A single subscription opens its own list immediately. Refresh, older uploads and list export are available here. A failed refresh preserves items and progress. The standalone file also carries a dated Veritasium list for an outage. The web project can bundle other lists with the preview tool.
- In a local file on Chromium with a mobile viewport, a live Veritasium handle lookup returned 10 videos. Refresh returned 15, then the archive request expanded the list to 50. Reloading and tapping the first upload opened the expected title in the player. This check did not measure streaming playback or use a physical Android device.
- The file-based regression suite uses simulated responses to check duplicate items, two channels with identical names, mismatched authors, service outages, imported JSON and optional bundled lists. It also verifies that channel requests avoid the old general-purpose proxies.
- The optional Worker supports public feed requests from local HTML files when explicitly enabled. Sync remains restricted. This release supplies HTML and source code.

## Earlier changes in StudyTube 1.3.0

## New in this release

- The Courses screen now creates courses from playlists, appends to an existing course, checks the last playlist for new lessons and supports manual ordering. A failed request or canceled preview leaves the course untouched.
- Lantern Isles is an optional five-chapter pixel adventure. It includes ten distinct opponents, a turn-based battle system, flashcard practice, five relics, a story journal and a separate free adventure. Each course gets its own progress.
- Course sync keeps the playlist ID and complete lesson order. The old 300-lesson truncation has been removed. Storage and service quotas still apply. Victory milestones are merged independently. Individual battle turns remain local.
- The Android test build is called **StudyTube Quest** and uses `com.studytube.app.quest`. Keep your existing installation until you have verified a backup and relinked local media.

## Features carried forward

The Home screen keeps Resume and the main study actions within reach. The new progress strip opens daily targets on the left and milestone details on the right. Storage, feed and sync actions live near the items they affect.

| Feature | What the app does |
| --- | --- |
| Storage manager | Reads saved media sizes from IndexedDB. Lists files largest first and distinguishes saved, missing and unlinked items. Removing a copy requires confirmation. Reconnecting a file keeps the original lesson ID and its study records. |
| Channel updates | Up to three channels refresh at a time. Repeated requests for one channel share a job. Each feed has a last successful update and its own retry control. An unsuccessful refresh leaves the saved videos available. While open, the app normally checks hourly and retries failed feeds after 15 minutes. |
| Device sync | Queues edits offline and retries after reconnection or temporary service failure. Conflicting server revisions trigger a fresh merge. Includes subscriptions, daily targets, review dates and badges in addition to the existing study records. See the [backend guide](worker/README.md). |
| Android picture-in-picture | The Capacitor plugin, activity, app preparation script and GitHub workflow work together. Playback, the user preference and device capability determine when native picture-in-picture is available. |
| Daily study | A default day requires 20 minutes of viewing and five distinct cards graded. Each goal is adjustable or can be disabled. Repeating one card on the same day counts once. The calendar follows device time. |
| Course review | A course filters the shared flashcard queue by lesson. Due reviews come first, with up to 20 new cards a day shared across courses on this installation. The next review time appears when applicable. |
| Achievements | Nine badges track your first note, a goal day, five and fifty distinct cards, an hour of viewing, a three-day streak, a finished course, ten completed videos and seven goal days. Earned badges persist across regular edits. |

## Existing libraries

Use a JSON backup before any move. The app reads the existing storage names and uses the last grade date on older cards to recover known review activity. Older versions retained only the latest grade for each card, so earlier daily counts cannot be fully reconstructed. Historical milestones first recognized on upgrade use the day of recognition. Files are separate from backups and sync.

## Checks

- The playlist test covers both public-page layouts, a simulated paginated API response, partial list confirmation, invalid and repeated entries, selection and ordering, appending new items, manual links and offline course creation. A separate browser check parsed a public 12-video playlist. The optional API path was tested with simulated pages, without a live API key.
- Browser playthroughs cover all ten encounters, a lost fight and retry, course requirements, flashcard practice, returning to the map, separate saves, the final chapter and progress after reload. A 305-lesson course and story victories were also checked between two isolated profiles.

- Browser checks cover local media, timed notes, cards, the offline shell, exports and imports, storage removal and relinking, orphan recovery, course filtering, goals, badge progress and saved preferences.
- The feed checks simulate malformed results and retries. A separate check loaded 15 entries from a public YouTube feed twice and confirmed stable counts.
- Two isolated browser profiles exercise encrypted requests against a local test service, offline edits, competing revisions, reconnection and a temporary server error. The Worker was also exercised locally in a Cloudflare runtime. Script tests simulate Google Sheets operations.
- The preview APK was built with a debug signing identity. Verification covered the signature, preview application ID, compiled native plugin, picture-in-picture manifest entries and a byte comparison of bundled web files against the source.
- The web bridge test simulates native callbacks. The supplied preview has not been tested on a physical Android device. Cloud services have not been deployed or connected to a live account. An individual YouTube video can have its own embedding and playback restrictions.

## Before a production release

1. Try a local video on a supported phone. Tap picture-in-picture, return to the app, then leave using Home. Check playback, note position, rotation and return. Repeat paused and with the preference disabled. Verify that the full YouTube player works on your intended host.
2. Configure the chosen backend with a disposable library. Check a round trip on two real devices and verify the data after one device goes offline. Review access controls, quotas and backup recovery before connecting important records.
3. Verify deployment URLs and sign the main application with the established release key. Preserve the installed package name for an in-place upgrade. The independent Quest build lets you test without replacing that app.
