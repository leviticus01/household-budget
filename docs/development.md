# Development

Read [architecture.md](../architecture.md) first. It holds the scope, data model and calculation rules. [CLAUDE.md](../CLAUDE.md) lists the rules that are easy to break, for people and AI assistants alike.

## Start

You need [nvm](https://github.com/nvm-sh/nvm), which installs the Node version in `.nvmrc`.

```sh
nvm install
npm install
npx playwright install chromium
cp .env.example .env
openssl rand -hex 32
```

In `.env`, replace the `SESSION_SECRET` placeholder with the random string. Then:

```sh
npm run dev:user:create
npm run dev
```

Open <http://localhost:5173>. The data is in `data/dev`, whatever `.env` says. To start over, stop the server and delete that folder.

If you also run the app for your own household, `npm run dev:load -- path/to/backup.db` replaces the development data with a copy of a backup. `data/dev` then holds your real finances, so keep it private. A file from **Export database** works too, but has no passwords: run `npm run dev:user:password` afterwards.

## Test

| Command               | What it does                                                                         |
| --------------------- | ------------------------------------------------------------------------------------ |
| `npm test`            | Runs the unit tests                                                                  |
| `npm run test:e2e`    | Builds the app and tests it at phone and desktop sizes, with groups of tests at once |
| `npx playwright test` | The same tests, one group after another. Use it for a single file                    |
| `npm run check`       | Checks types                                                                         |
| `npm run lint`        | Checks formatting and code style                                                     |
| `npm run format`      | Fixes formatting                                                                     |
| `npm run screenshots` | Makes the README's pictures again, with invented data                                |

Tests use temporary databases. Unit tests sit next to the code, as `src/**/*.test.ts`, and end-to-end tests are in `tests/e2e/`.

`tests/install/test.sh` tests the installer. It changes the computer it runs on, so use a new virtual machine. GitHub runs it, and all the others, for every change.

## Docker

This builds the image from the code and runs it on <http://localhost:3080>, with its own data:

```sh
mkdir -p data/docker backups/docker
docker compose up -d --build
docker compose exec app npm run user:create
```

On Linux, run `sudo chown 1000:1000 data/docker backups/docker` first. Never open a container's database from outside while it runs.

`docker-compose.yml` is only for this. Servers use the files in `deploy/`.

## Change the database

1. Edit `src/lib/server/db/schema.ts`.
2. Run `npm run db:generate -- --name=what_changed`.
3. Read the new SQL file in `drizzle/`, then commit the whole folder.

The app applies new migrations when it starts. Never edit one that has been released; add another.

## Change the icon

Replace `static/icon.svg` with a square picture that has nothing important near its corners, then run `npm run icons`.

## Release

1. Run `npm version 1.2.0 --no-git-tag-version` with the new number. [CHANGELOG.md](../CHANGELOG.md) says what the numbers mean.
2. Add the version to the top of the changelog, written for the people using the app, and say if it changes the database. A unit test checks that the numbers match.
   For a new major version, also change the number after `BUDGET_VERSION:-` in `deploy/install.sh`, `deploy/compose.yml` and `deploy/compose.caddy.yml`, which a test checks too, and start the notes with a **To update from** line: servers stay on the old one until their `.env` is changed.
3. Commit, tag that commit with `git tag -a v1.2.0 -m "Version 1.2.0"`, and push both.

GitHub then runs every test, publishes the images, and creates a GitHub release with the changelog's text and `deploy/install.sh`. Servers get the images with `update.sh`; new installations download `install.sh` from the newest release.

If a job fails for a reason outside the code, such as a network error, choose **Re-run failed jobs** on GitHub. It is safe to repeat. If the code needs a fix, release it as a new version: never move a tag that has been pushed.
