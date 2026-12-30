# Youmaxing at home

Use your Mac as the host for one private account. This runs a separate copy of the full app with PostgreSQL, Auth, REST and Realtime. No Supabase Cloud project, Vercel changes or AI keys are needed. External integrations that require paid API keys remain unavailable unless you configure them separately.

## First launch on a Mac

If you have Node 20 and npm, keep them. The launcher downloads Node 24 once under ~/.youmaxing-home/runtime for this app only. No Homebrew is needed. Run `node scripts/home/start.mjs --runtime-check` to verify the runtime independently.

For a new Mac, install [Node 24 LTS](https://nodejs.org/en/download), [Docker Desktop for personal use](https://www.docker.com/products/docker-desktop/) and Git. Open Docker Desktop. For phone access install [Tailscale](https://tailscale.com/download) on your Mac and phone and sign in to the same personal network on both. Use a private network you control. Other devices allowed by your network policy can reach the login page.

Run in Terminal using a new checkout. The first run downloads containers, installs packages and builds the app.

```sh
git clone -b feature/private-home https://github.com/QCNachos/Youmaxing.git "$HOME/Youmaxing-Home"
cd "$HOME/Youmaxing-Home"
node scripts/home/start.mjs --phone
```

If Tailscale is missing or disconnected on first launch, setup continues on the Mac. To check phone readiness without starting Docker, run `node scripts/home/start.mjs --phone-check`. When both devices are connected, stop the Mac-only app with Ctrl+C and restart with `--phone`. Your local account and database stay in place. An existing phone installation will not silently change its address.

Enter your preferred email in Terminal. A password is generated and displayed once. Save it immediately in your password manager. The account is local and already confirmed. No email will arrive. Public signup is disabled. If Tailscale prompts you to enable HTTPS or Serve, follow its instructions. Use the printed HTTPS address on both devices. Avoid Tailscale Funnel or router port forwarding.

Sign in at /login. Finish onboarding if prompted. Open Journal, then save a test day and reload on your other device. Use the account URL ending in /journal.html. The ?device=1 option saves only to one browser. Changes appear after a reload. Save before switching devices.

For Mac-only use, omit --phone and open http://localhost:3321/login. If you switch modes, the launcher rebuilds for the new address and the same private database is retained.

## Next time

Keep Terminal running, Docker Desktop running, your Mac awake and Tailscale connected. After a restart run the following again.

```sh
cd "$HOME/Youmaxing-Home" && node scripts/home/start.mjs --phone
```

Ctrl+C stops the app. To stop the private share and the database as well, run these commands in the checkout. If Tailscale is installed as a standalone CLI, use tailscale instead of the application path.

```sh
/Applications/Tailscale.app/Contents/MacOS/Tailscale serve --https=8443 off
node scripts/home/start.mjs --stop
```

## Existing entries and backups

Open the old browser journal on each device and use Export journal. In the new account journal choose Import missing days. Existing dates take precedence. Check the result before removing old data. Exports are unencrypted, so store them privately.

The Mac stores data in the Docker volume youmaxing-home_home-data and credentials under ~/.youmaxing-home. Keep both. Do not reset Docker or prune volumes. Daybook exports cover only the journal. Use `node scripts/home/start.mjs --phone --upgrade` for existing installations. Save drafts on both devices first and stop the old server. This requires the original database, a login and the same site address. Upgrade mode runs the app tests, TypeScript, lint and production build locally before starting the database update. After backup it compares account IDs, complete journal rows and workouts inside the training patch transaction. A mismatch aborts the transaction. If a check fails, keep your original volume and backups. Do not retry in fresh-install mode. On subsequent starts the launcher saves a private folder in ~/.youmaxing-home/backups before changing configuration or applying the additive training patch. It checks the mounted volume, reads the archive index and decompresses the dump. This is not a restore test. An error stops startup. Never remove the volume to fix an error.

Each completed folder contains database.dump (PostgreSQL custom format), .env and home.json. These contain sensitive data and keys, unencrypted. Keep a protected copy on separate storage. Backups accumulate until you remove them. For recovery, keep the original volume intact, restore into a separate compatible Supabase instance with the original roles and keys, and verify your login, journal and other records before switching. A .partial file indicates an unfinished backup. Browser-only data, unsaved drafts and external files are outside the database.

This is a personal deployment. It does not restore a deleted hosted database. The launcher uses the upstream Docker files at a pinned revision and binds the app and gateway to loopback. Reserve ports 3321, 58421 and Tailscale HTTPS 8443 for this app.
