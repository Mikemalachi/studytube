# Optional channel relay and library sync

You can use local playback and study tools without an account. The two options below are alternatives for syncing a library. Browser channel requests use RSS2JSON, Feedly and Jina Reader by default. A custom relay takes priority if configured. Android tries YouTube directly first.

## Google Sheets

1. Create an empty spreadsheet you control. Use **Extensions → Apps Script**. Paste the contents of `google-sheets-sync.gs`. **Settings → Data & sync → Set up Google Sheets → Copy the script** provides the same code.
2. Read the script and deployment permissions. It creates a tab named StudyTubeSync in this spreadsheet, uses a script lock for writes and stores revision numbers, update times and encrypted data split across cells.
3. If you accept a publicly callable endpoint, deploy the script as a web app that executes as you and can be accessed by anyone. Keep the spreadsheet itself private. If your account blocks this access level, use the Worker option.
4. In **Settings → Data & sync → Use Google Sheets instead**, paste the deployed web app URL ending in `/exec`. Choose **Turn on sync** on the first device only. Wait for a successful sync before adding another device.

The Sheets script accepts up to 2,097,152 characters of encrypted data per library. Large note images can fill this quickly. This script handles library storage only. It cannot fetch channel feeds.

## Cloudflare Worker

1. In `wrangler.toml` change the app origin in `ALLOWED_ORIGINS` to match your web host. Include scheme, host and any port, with no path. Keep `https://localhost` for Capacitor Android. Keep the `LIBRARIES` binding and first SQLite migration.
2. Review your account's resource limits and decide on access restrictions before deployment. The included code is intended for a personal deployment. For a local run from `worker/`, use `npx wrangler dev`. To publish to your own account, use `npx wrangler deploy`.
3. In **Settings → App & network → Your own relay**, enter your deployed HTTPS address in the form `https://your-worker.example/?url={url}`. Choose **Test channel connection**. The app uses the origin of this URL for sync.
4. In **Data & sync**, clear any previously configured Sheets address if switching services, then select **Turn on sync** on the first device. Verify the status and save a backup before joining another device.

For an optional relay serving a downloaded HTML file, set ALLOW_LOCAL_FEEDS to the string "true" in wrangler.toml. This allows GET requests for the public YouTube paths from any opaque browser origin, including sandboxed frames. The default is disabled. The sync API still rejects opaque origins. Use the hosted site or Android for Worker sync.

The Worker routes selected public YouTube URLs including public playlist pages and stores encrypted libraries in a SQLite Durable Object per ID. It checks each write against the stored revision. A stale write returns the newer version so the client can merge and retry. The Worker accepts up to 8,388,608 encrypted characters per library.

## Connect a second device

Export backups on both devices first. Use **Show QR** on the configured device, then **Scan QR** or **Paste a setup link** on the second one. You can also configure the same backend and use **I already have a sync key**. New keys create separate libraries. Check **Sync now** on both devices, then confirm a small change in each direction. Keep clocks accurate because competing edits to one record use timestamps.

Keep the key, QR code, setup links and backend identifiers private. The key is stored locally, separately from backups. The services receive encrypted library contents and metadata. The Worker sees any YouTube URLs requested through it. Neither sample backend includes user accounts. Someone with the storage address and a library ID could overwrite or erase its data. Browser origin filtering alone cannot prevent this. Limit access and traffic on your deployment and keep independent backups.

Your local audio and video files remain on each device. A synced local lesson may say **Missing from device**. Open **Storage manager → Missing → Relink** and select the corresponding file.
