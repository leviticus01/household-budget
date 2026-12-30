#!/usr/bin/env bash
# Backs up, then updates Household Budget to the newest version that .env allows. Run it with sudo.
set -euo pipefail

die() {
	printf '\nStopped: %s\n' "$*" >&2
	exit 1
}
setting() { sed -n "s/^$1=//p" .env; }

main() {
	((EUID == 0)) || die "Run it with sudo: sudo $0"
	cd "$(dirname "$(readlink -f "$0")")"
	local folder=$PWD image old='' new backup
	[[ -f .env ]] || die "There is no .env in $folder. Run install.sh first."
	image=$(setting BUDGET_IMAGE):$(setting BUDGET_VERSION)

	echo 'Backing up...'
	if [[ -n $(docker compose ps -q --status running app) ]]; then
		old=$(docker compose exec -T app node -p "require('./package.json').version")
		backup=$(docker compose exec -T app npm run -s backup) || die 'The backup failed, so nothing was changed.'
	elif [[ -f data/budget.db ]]; then
		backup=$(docker compose run --rm -T --no-deps app npm run -s backup) || die 'The backup failed, so nothing was changed.'
	else
		die "There is no budget in $folder/data."
	fi
	echo "$backup"

	echo 'Downloading...'
	docker compose pull -q || die "The download failed, so nothing was changed. The app still runs as before."
	new=$(docker run --rm --network none --entrypoint node "$image" -p "require('./package.json').version")
	docker run --rm --network none --entrypoint tar "$image" -C /app/deploy -cf - \
		compose.yml compose.caddy.yml Caddyfile update.sh | tar -xf - -C "$folder" --no-same-owner

	echo "Starting $new..."
	if ! docker compose up -d --wait; then
		die "Version $new didn't start. See why with: cd $folder && sudo docker compose logs app
To go back${old:+ to $old}:
  1. cd $folder && sudo docker compose down
  2. Set BUDGET_VERSION=${old:-the version you had} in .env
  3. Put the backup above in place of data/budget.db, and move data/budget.db-wal and data/budget.db-shm
     away if they exist
  4. sudo docker compose up -d --wait"
	fi
	# Caddy reads its settings only when it starts
	if [[ $(setting COMPOSE_FILE) == *caddy* ]]; then docker compose restart caddy; fi

	if [[ $old == "$new" ]]; then
		echo "Already on the newest version, $new."
	else
		echo "Updated${old:+ from $old} to $new. What's new is in Settings."
	fi
	exit 0
}

# Read to the end before starting, because the update replaces this file
main "$@"
