#!/bin/sh
# Backs up the database from any folder, for cron and other schedulers. By hand: npm run backup
set -eu
cd "$(dirname "$0")/.."

# Schedulers don't load the shell profile that puts nvm's Node on the PATH
if ! command -v node >/dev/null 2>&1; then
	PATH="${NVM_DIR:-$HOME/.nvm}/versions/node/v$(cat .nvmrc)/bin:$PATH"
fi

exec node --env-file-if-exists=.env scripts/backup.ts
