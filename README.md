# StudyTube 1.4.0

Study a YouTube video or a local recording, take notes at a specific moment, and review your own flashcards. The web app, installable PWA and Capacitor Android project share the interface in `www/`. There is no web build step.

## Start here

For a downloaded HTML file, use a browser that runs JavaScript. A new file can have its own storage. In the old file, use **Settings → Data & sync → Export backup** before switching. If the new file opens with an empty library, use **Import backup** there. Import replaces the active library.

In the supplied standalone HTML, open **Home → Add channel** and tap **ልሳነ ሱራፊ / Lisane Surafi**. You can also paste the shared YouTube link. The file includes 100 video links from 18 December 2026. The list opens immediately and StudyTube checks for updates using the channel ID. If you are offline, tap **Refresh** when you reconnect. Watching YouTube videos requires internet.

To follow a creator, go to **Home → Add channel**. Paste a handle such as `@veritasium`, a YouTube channel link, a public video link or a UC channel ID and tap **Add channels**. One channel opens directly to its uploads. If it is already in your library, open **Channels**, select it and tap **Refresh**.

- **Load older videos** checks Feedly for up to 50 recent entries and can also check the channel’s public uploads playlist. The number available depends on the channel and the feed service. A refresh keeps earlier entries, notes, bookmarks and progress.
- **Save list** exports up to 500 recent titles, public video links as IDs and dates. Use **Add channel → Import a saved channel list** to open this JSON or a public YouTube Atom feed. Saved lists are labelled until the next live update. Playback still needs internet.
- A channel view uses the channel ID, even when two creators have the same name. The general feed limit applies only to combined feeds. Hidden keyword filters still apply in the channel view.

On Android, the separate **StudyTube Workshop** test APK has its own storage and application ID. Keep your current app installed. To try your existing library, use **Settings → Data & sync → Export backup** in that app and **Import backup** in Workshop. Keep your original recordings and reconnect them in Storage manager. For a trial, leave sync turned off so changes stay in Workshop.

| Task | Where to go | What to expect |
| --- | --- | --- |
| Turn a playlist into a course | **Home → Courses → Add playlist** | Paste the link and preview the lessons. Check the order, adjust the selection and name the course. |
| Follow a course | **Courses → select a course → Start course** | Finish, enjoy a short break and continue automatically. |
| Play the optional adventure | **Courses → select a course → Story mode** | Explore the five Lantern Isles. Every course has a separate save. Use the Story button in the player to return after a lesson. |
| Play without a course | **Home → Story mode → Free adventure** | The five bosses are available in sequence with no lesson requirement. |
| Free up space | **+ → Storage manager** or **Settings → Data & sync** | Search by file name, see sizes, remove a saved copy, relink a missing file or recover an unlinked copy. Removing the copy preserves the lesson, notes, timestamps and review schedule. |
| Update channels | **Channels** | Refresh all or retry one channel. The last successful feed stays visible during failures. **App & network** controls automatic checks while the app is open. |
| Connect devices | **Settings → Data & sync** | Use your own Google Sheet or Cloudflare Worker. Check pending changes, the last successful sync and the next retry here. See [setup](worker/README.md). |
| Use Android picture-in-picture | **Settings → Preferences → Picture-in-picture on Android** | On a supported device, start playback and tap the picture-in-picture button or go Home. The setting is enabled by default on supported devices. |
| Set daily goals | **Home → Daily goal** | Start with 20 minutes and 5 distinct cards. Set a target to zero to skip it. Complete both active targets before local midnight. |
| Review just one course | **Home → Courses → select a course → Review** | Review appears when eligible cards are available. The course shares the main review schedule and daily allowance. |
| Check milestones | **Home → trophy** | See your progress toward nine badges and when you earned each one. |

Storage manager handles saved copies of video and audio you open from your device. It cannot access YouTube’s private downloads or videos stored in other apps. Keep originals because a browser or OS can clear site storage.

## Robot Workshop

Choose **Home → Robot Workshop** and select a course, or open **Courses → your course → Robot Workshop**. If you have no courses yet, use **Open Courses** to create one or import a playlist. Each course keeps its own build. You choose its appearance independently of the subject.

- **Paint** lets you change the shell and trim independently. The rainbow swatch opens the system color picker. Choose metallic, chrome, rust, glow, camouflage or a translucent shell.
- **Body** changes head size, arm length, shoulder width and leg height. Try boots, wheels, tank tracks, spider legs and hover engines.
- **Arms** uses the robot’s own left and right. Choose a hand, a mechanical claw or one of seven stylized weapon designs. For weapons you can choose a built-in arm or a gun held in the hand on either side.
- **Gear** includes wings, hats, headphones, cape, scarf, backpack and two companions. Tap highlighted gear to take it off.
- **Stickers** lets you tap a design and tap your robot to place it. The sliders change size and angle. Tap **Draw logo** to sketch with a finger and **Use logo** to add it to your sheet. Other builds can copy your most recent logo. Each build stores up to 12 custom logos and 80 stickers.
- **Style** controls expressions, synthesized robot sounds, walk cycles and victory gestures. The default voice is silent. The motion previews and finale respect reduced motion preferences.

Each new completed video in a course earns 25 virtual coins once. Spend 25 coins each on an optional pocket cat, star rifle, dragonfly wings or arcade voice. The selection menu asks before spending. Previously completed lessons also count when you open the editor. The course order and completion criteria stay the same for every build.

Finish the last outstanding lesson for the assembly sequence and 3D victory turn. Drag the model to rotate it. Name it, edit it or use **Photo** to export a PNG from the current angle. Open **Robot Museum** to see completed builds. A completed course from an older version can be claimed by opening its workshop. Replaying the course keeps one exhibit and changing its design updates that exhibit. Removing a course keeps its completed robot. Erasing the entire library or clearing app storage removes the collection.

The museum and designs live on this device. They are included in **Settings → Data & sync → Export backup**. The optional cloud sync service does not copy robot records. Export before switching files, browsers or devices. Import replaces the destination library. Video files themselves must be retained separately.

## Automatic course playback

Open **Home → Courses**, choose a course and tap **Start course** or **Continue course**. When a video ends or you tap **Finish**, StudyTube credits the lesson. By default a five-second robot reward shows the next title before the next lesson loads. **Play next now** skips the countdown. **Stay here** cancels it. **Customize** pauses the handoff and opens the editor. When you are ready, tap **Play next** in the editor.

**After each lesson** in a course and **Settings → Preferences → After a course lesson** change the same preference for all courses on this device. You can also choose the eight-second star break, immediate playback or staying on the current video. Existing selections are retained. After all the lessons are complete, the first graduation opens the 3D exhibit. A note in progress or another open panel can delay the reveal.

- Progress can be credited after 92% as before. The break waits for the actual end or an explicit tap on **Finish**. A draft stays attached to its video while the file remains open. Finish editing a note or dismiss the keyboard to let the break start.
- The next available lesson follows the course order. A video opened outside Courses can continue automatically when it belongs to exactly one course. If it belongs to several courses, open it from the course you want to follow.
- A browser may require tapping the next video to start sound or playback. If you use the basic YouTube fallback, tap **Finish** because that player cannot report the end. StudyTube cannot detect the end of a video watched in a separate app.

## Watching and writing on your phone

- Portrait video uses the full width. Tap **Write a note** to put the video above the keyboard. The toolbar holds timestamps, flashcards, templates, photos and handwriting. Tap the down arrow to close the keyboard and keep your draft. Tap **Add** to save it.
- Turn the phone sideways to use two columns. Tap the four corners to expand the video. The notebook button opens the editor beside the picture. Tap the inward corners to see the regular controls again.
- Turn on **Pause on type** before writing if you prefer to pause playback while taking notes. Some YouTube embeds have limited player controls.

## Playlist imports

For the included Proko course, open **Home → Courses → Add playlist**. Tap **How to Draw a Comic Page | David Finch** under **Saved playlist** and then **Create course · 9 lessons**. The shortcut uses a list of nine public links saved on 18 December 2026. It works offline for creating the course. Playback and checking for new lessons need a connection.

Paste a public YouTube playlist URL, a link containing `list=` or a playlist ID into **Add playlist**. A playlist-only URL in the Home link field also opens the importer. A watch URL on Home continues to play that single video.

- Select the lessons to keep. The preview preserves the source order, counts detected unavailable items and removes repeated video IDs. You can start Story mode immediately with the switch below the list. Video files stay on YouTube.
- For an existing course, open it and choose **Add playlist**. New lessons are appended in order. The last imported source can be checked again with **Check playlist for new lessons**. Earlier lessons and manual ordering are preserved. If you deliberately removed a lesson, deselect it when it is offered again.
- Android tries the playlist page directly first. A configured relay also takes priority. Browser lookups can send a public playlist ID to Jina Reader and RSS2JSON. Tracking parameters are removed. Readers can be unavailable, delayed or incomplete. Use **Saved playlist** to open the bundled list without a lookup.
- If the preview is short, you can accept the visible lessons and add missing video links later. The app warns about gaps, a feed that stops at 10, and other detected partial responses. Compare the order and lesson count with YouTube.
- **Advanced → Use a YouTube API key** is optional. A key for the YouTube Data API allows StudyTube to ask Google for each available page in succession. No key is included. If you choose this method, enter your own key for that preview. The app sends it only to Google and omits it from saved data, exports and sync. Private, removed or unavailable videos may still be missing.
- You can also paste one video link or ID per line, optionally followed by a space and a title. This works offline for course creation. Watching those videos still requires a connection. Try smaller groups if the browser is low on space.

## Lantern Isles

Choose a course in the map header or select **Free adventure**. Each island has a creature, a boss, a relic and a chapter of the keeper’s story. Tap any island to inspect it. The journal records the story so far and explains combat.

1. Defeat the first creature to reveal the boss. The five course bosses require 20%, 40%, 60%, 80% and 100% lesson completion, rounded up. A short course can unlock more than one requirement in a single lesson. Existing completed lessons count.
2. Choose **Study next lesson**. Watch past 92% or tap **Finish**. Choose **Stay here** during a break and tap **Story** in the player to return. Normal course controls, reordering and flashcard scheduling remain available.
3. Read the next enemy hit. **Strike** adds a spark. **Guard** blocks a hit and counters heavy attacks. **Flare** spends three sparks to attack and heal. **Recall** lets you practice one flashcard per battle. In a course, it draws from completed lessons. Free adventure can use any card. Practice does not change the card’s review date.
4. Win the fight and light a beacon. Losing a fight lets you retry without losing previous victories. You earn 10 XP per completed course lesson, 20 per creature and 60 per boss. Victory progress syncs through your configured backend. The current fight stays on this device and is included in a JSON backup. Deleting a course removes its adventure.

You can hide the Home banner in **Settings → Preferences → Show Story mode on Home**. The course screen still offers Story mode. The map and battles work offline with bundled art, fonts and scripts.

## Try it locally

From the unzipped project directory, run either command. The Python option uses only its standard library. The npm option can fetch the static server on first use.

```sh
python3 -m http.server 5173 --bind 127.0.0.1 --directory www
```

```sh
npm run serve
```

Open [StudyTube on localhost](http://localhost:5173). For a quick check, choose **Open file** and select a short video or audio clip. Pause at 0:12. Tap the stacked cards above the note box, save a question and answer, and select **Home → Flashcards**. Tap the timestamp during review to return to that moment.

To build a separate single-file preview with the styles, scripts, font, icons and illustration embedded, run the following command.

```sh
python3 tools/preview.py
```

Open `StudyTube-Preview.html` in a browser that runs JavaScript. Some phone file viewers only show the document or block local storage. Use the served app for installation, stable browser storage, YouTube embeds, camera access and sync. The preview does not install a service worker.

To bundle offline channel or playlist metadata, append one or more JSON files after the output name. See the examples directory for the two supported formats. You can add a `handle` without the @ and an `asOf` date to each list. These help the app identify and date a fallback. No channel is followed automatically. The bundled Veritasium list contains 50 titles and public video IDs from 18 December 2026. To reproduce the supplied standalone file, run this command at the project root.

```sh
python3 tools/preview.py StudyTube-Workshop-1.4.0.html examples/lisane-surafi.json examples/veritasium.json examples/proko.json
```

## Updating an existing installation

1. In the old app, export a JSON backup from Settings. Keep the original media files separately.
2. For a web update, replace the complete contents of the deployed site with the contents of `www/` on the same origin and installation path. Replacing only `index.html` will leave out required assets. For Android, preserve the installed application ID and signing identity when updating.
3. Reopen the app in the same browser profile. Check History, a saved note and Resume. The redesigned version reads the existing `studytube_v1` library, `studytube_sync_v1` configuration, and `studytube_files` and `studytube_img` IndexedDB stores.
4. When moving between browser profiles or devices, use **Settings → Data & sync → Import backup**. Check the counts before confirming. Import replaces the current library and preferences, and changes may propagate if sync is enabled. For a missing local video, open its entry and select **Choose file** to reconnect it to its notes.

Keep a separate copy of your backup. Notes, pictures, progress and settings are in the backup. The local media bytes and the separate sync key are excluded. Use a backup you trust. A backup export differs from a JSON export of notes.

## Using the app

- **Home** shows the most recently updated unfinished video once more than five seconds have been saved. Use **+** for a new link while a Resume button is visible. The weekly chart summarizes recorded watch time.
- **Search** opens with the magnifying glass, `/`, or Ctrl/Cmd + K. Search by channel, course, video title or note text. Selecting a note opens the video at the saved moment.
- **Player** places notes beside the video on wide screens and underneath it on phones. Use the skip buttons or left/right arrows, hold Shift for ten-second steps, and use `[` and `]` to change speed. A–B marks the start and end of a loop. Set checkpoints to jump back or pause for reflection. Focus hides navigation. The mini player is draggable by its bar.
- **Notes** capture the time when you start typing. Tap the timestamp chip to update it or insert an extra time at the cursor. Save with Add or Ctrl/Cmd + Enter. Unsaved text drafts stay with their videos until you reload or close the tab. Use Edit to change text, time or attachments. Open the pen for handwriting or attach up to six images. Images can also be pasted.
- **Flashcards** use the stacked cards button for a question and answer. Selecting text first hides those words for a fill-in-the-blank card. The original `Question :: Answer` and `{{c1::answer}}` formats still work. Review with Show answer and rate each card from Again to Easy. Keys 1–4 select a grade.
- **Library** has a section picker beside the scrolling tabs. Organize courses in sequence, group videos, prioritize Watch later and inspect your activity. Under Manage library, Unpin all keeps the text of each note. Read the confirmation before clearing other sections.
- **Channels** accepts handles, links and YouTube channel IDs. Paste one per line or separate them with commas. The video limit and keyword filters in Preferences affect the feed without deleting saved videos.
- **Settings** groups appearance, player behavior and filters under Preferences. Data & sync contains backup, note exports, QR setup and sync. App & network contains installation and relay controls. Choose a preset accent, a custom color and one of seven backgrounds.
- **Export** from the player for one lesson or from Library for all notes. The formats are PDF, PNG, Markdown, HTML and JSON. Local media should travel separately.

## Hosting and external services

Serve all of `www/` over HTTPS. The existing GitHub Pages workflow publishes that directory on a push to `main` or a manual run. Configure Pages for GitHub Actions in your repository. Review the included workflows before pushing as both can run on `main`.

The service worker caches the interface and assets after its first successful load. Saved notes and local recordings can be used offline. YouTube videos, channel refreshes, remote thumbnails and cloud sync need a network connection. Bump the cache version in `www/sw.js` when publishing a new shell.

- **YouTube playback** uses the direct player or the compatibility page `www/yt.html`. Keep that file with the rest of the site. The basic player has limited controls and does not provide accurate timestamps. For another host, review `PROXY_DEFAULT` and `WEB_APP_URL` in `www/app.js`. They retain the original repository’s fallback URLs for native playback and shared links.
- **Channel feeds** in the browser use RSS2JSON, Feedly and Jina Reader. If feed readers cannot resolve a handle, StudyTube checks the handle and channel ID in the public channel page and reads the Videos tab. It can also check the channel’s uploads playlist if the feed is unavailable. These services receive public channel handles, links or IDs and may cache or delay updates. YouTube oEmbed verifies video authors for directory matches. Android tries YouTube directly first. A configured [Worker](worker/README.md) takes priority over the public feed readers. For diagnostics use **Settings → App & network → Test channel connection**. No account or API key is needed for these lookups.
- **Optional sync** requires a configured Worker or Google Sheets integration. No account is preconfigured. The Google Apps Script is embedded in the client. Find **Data & sync → Set up Google Sheets → Copy the script**. Review the script and its deployment permissions before use. The sync code uses per-item timestamps when merging changes, so keep device clocks accurate.
- **Moving setup** uses Show QR on the configured device, then Scan QR or Paste a setup link on the new one. This can copy relay configuration, followed channels and an active sync key. Keep setup links and QR codes private. For a full transfer without sync, use a JSON backup.

## Android

Use Node 22.13 or later, Python 3.9+, JDK 21 and the Android SDK with platform 35. The Android Studio step is optional if building from the command line.

```sh
npm ci
npm run android:add
npm run android:sync
npm run android:open
```

Run the add command once, then repeat the sync command after changing web or native files. Each npm command that prepares Android runs `tools/prepare_android.py`. It copies the two native Java files and icons, sets the version, adds the optional camera feature and permission, and configures the activity for picture-in-picture. The included APK workflow also runs this preparation step.

For a test installation beside the original, run the next command from the project root after syncing.

```sh
cd android
./gradlew assembleDebug -PstudyPreview=true
```

The result is `android/app/build/outputs/apk/debug/app-debug.apk` with ID `com.studytube.app.workshop`. A normal build without that flag keeps `com.studytube.app`. Debug packages use a development signing key. For a production update, use the existing release signing identity and a higher version code than the installed release.

The native setting is shown only on devices reporting Android picture-in-picture support. Android 8–11 use the leave hint and Android 12+ use auto-entry. The player reports playback state through Capacitor. The basic YouTube fallback cannot report playback reliably, so use the full player or a local video to test. In-app mini player controls are separate.

## Tests

The optional smoke test runs a disposable local HTTP server, generates a short audio clip in memory, simulates a feed and blocks external requests during the interaction tests. It uses fresh browser profiles.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/smoke.py
python3 tests/features.py
python3 tests/channel_html.py
python3 tests/playlist_html.py
python3 tests/player_phone.py
python3 tests/lesson_flow.py
python3 tests/workshop.py
python3 tests/journey.py
node --test tests/relay.test.mjs tests/channel_page.test.mjs
```

Set `CHROMIUM_PATH` to use an existing compatible executable. The feature tests exercise two isolated browser profiles, simulated feed failures, offline edits, retries, local storage cleanup, badges, review filtering and a simulated PiP bridge. The Node checks use built-in SQLite and a local stand-in for the Sheets API. No live user accounts are needed. See [release checks](REVIEW.md) for what still needs device or service testing.

## Project files

| Path | Purpose |
| --- | --- |
| `www/index.html` | Main page, icon symbols, controls and dialogs |
| `www/interface.css` | Responsive layout, themes, navigation, forms and player |
| `www/study-tools.css` | Drawing, review, statistics and specialist controls |
| `www/lesson-flow.js` | Lesson order, rewards, star break and automatic advance |
| `www/robot.js`, `www/workshop.js`, `www/workshop.css` | 3D models, placement, course builds and museum |
| `www/app.js` | Data, playback, notes, feeds, search, review, sync and export |
| `www/feeds.js` | Public channel lookup, verification, feed readers and saved list parsing |
| `www/playlists.js` | Public playlist preview, optional paginated requests and manual link imports |
| `www/adventure.js`, `www/isles.js`, `www/quests.css` | Story, battle rules, original pixel art, responsive world and course controls |
| `www/vendor/` | QR libraries and third-party notices |
| `www/fonts/`, `www/art/` | Local DM Sans font and original lake illustration |
| `www/manifest.webmanifest`, `www/sw.js` | Installation and offline shell |
| `www/yt.html` | YouTube compatibility page |
| `android-native/`, `tools/prepare_android.py` | Native activity, Capacitor plugin and Android setup |
| `worker/` | Optional Cloudflare relay and Google Sheets backend |
| `tests/`, `tools/preview.py` | Local checks and standalone preview bundler |

DM Sans and Pixelify Sans are bundled with their SIL Open Font Licenses in `www/fonts/`. The Lucide icon subset and the original QR libraries have notices under `www/vendor/`. Web and Android launcher icons are retained from the uploaded project.

