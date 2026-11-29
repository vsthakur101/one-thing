# One Thing

A single-focus study app that runs on your own machine. One active course, a daily plan, short sessions that grow from 10 to 30 minutes. Your data lives in a local SQLite file.

## Run it

```bash
npm install
npm run build
npm start          # http://127.0.0.1:3000
```

Day to day you only need `npm start`. Use `npm run dev` while changing code. The server listens on 127.0.0.1 only, so nothing else on your network can reach it.
Port 3000 busy? `npx next start -H 127.0.0.1 -p 3100`. Your data does not depend on the port.

## Where your data is

`data/one-thing.db` (SQLite). It is a normal file, so it is not tied to a browser, port or the Dock app.

- A backup is copied to `data/backups/one-thing-YYYY-MM-DD.db` the first time the server starts each day.
- To use another location: `ONE_THING_DB=/path/to/one-thing.db npm start`.
- To look inside: `sqlite3 data/one-thing.db ".tables"`.
- `data/` is in `.gitignore`. Never commit it.
- Backlog > Export JSON still works as an extra copy, and Import still loads one. Import replaces everything.

If you used an earlier version that kept data in the browser, it is copied into the database automatically the first time you open the app, as long as the database is empty.

## Install on your Mac

With the server running, open http://127.0.0.1:3000 in Safari (macOS Sonoma 14 or later) and choose File > Add to Dock. The server still has to be running for the app to open.

## The three rules

1. Start small: 10-minute sessions. 3 completed in a row moves up a step (10, 15, 20, 25, 30). 2 abandoned in a row moves down one.
2. One active course. New ideas go to the Parking Lot (press `P` in a session) or the locked queue. Swapping needs a written reason.
3. The app plans for you: remaining chapters divided by days left gives today's target.

## Keys in a session

`Space` pause / resume, `P` park a thought, `Esc` end the session.

## Where things live

- `src/lib/logic.ts`: ladder, daily plan, streak (pure functions, tested)
- `src/lib/store.ts`: Zustand store
- `src/lib/serverStorage.ts`: saves the store to the database through `/api/state`. It refuses to write until it has read the database successfully once.
- `src/server/repo.ts`: SQLite tables, load and save (one transaction, all or nothing)
- `src/server/db.ts`: opens the database file, daily backup
- `src/app/api/state/route.ts`: the API. It rejects requests that come from other websites.
- `src/components/`: Today, Focus, Backlog, CourseForm

## Tests

`npm test` runs the logic tests and the database tests (round trip, rollback on a failed save, invalid payloads).

## If `npm install` fails on better-sqlite3

It is a native module. If no prebuilt file matches your Node version it compiles locally and needs the Xcode command line tools: `xcode-select --install`, then `npm install` again.

## Start at login + daily nudge (macOS)

The server starts when you log in, and a small dialog asks "Ten quiet minutes of <course>?" at a time you pick.
It stays silent on days you already finished a session. Start opens the app.

```bash
npm run build                                   # once, and after any code change
bash scripts/install-autostart.sh 19:00 daily   # or: 07:30 weekdays
bash scripts/nudge.sh                           # try the dialog right now
bash scripts/uninstall-autostart.sh             # remove both (data untouched)
```

Change the time by running the install command again. Server log: `~/Library/Logs/one-thing.log`.
After changing code: `npm run build && launchctl kickstart -k gui/$(id -u)/com.onething.server`.
If something else is using port 3000 (a terminal running `npm start`), stop it first.
