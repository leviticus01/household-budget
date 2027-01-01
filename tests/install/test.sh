#!/usr/bin/env bash
# Tests install.sh and update.sh on an Ubuntu computer made for it, such as GitHub's or a new virtual
# machine: test.sh tailscale, or test.sh caddy. Needs the images $BUDGET_IMAGE:1 and $BUDGET_IMAGE-caddy:1 in Docker.
set -euo pipefail
cd "$(dirname "$0")"
[[ ${BUDGET_INSTALL_TEST:-} == yes && $EUID == 0 ]] || { echo 'Set BUDGET_INSTALL_TEST=yes, as root'; exit 1; }
[[ ! -e /opt/household-budget && ! -e /etc/cron.d/household-budget ]] || { echo 'The app is installed here'; exit 1; }

export BUDGET_IMAGE=${BUDGET_IMAGE:-budget-test} BUDGET_VERSION=1 BUDGET_WAIT=1
WORK=$(mktemp -d)
fail() { printf '\nFAILED: %s\n' "$*"; exit 1; }
check() { local what=$1; shift; "$@" || fail "$what"; echo "ok: $what"; }
same() { [[ $1 == "$2" ]] || { echo "got '$1', not '$2'"; return 1; }; }
login() { # address, origin, password, then more for curl
	local address=$1 origin=$2 password=$3; shift 3
	curl -ks -o /dev/null -w '%{http_code}' "$@" -H 'Accept: text/html' -H "Origin: $origin" --data-urlencode username=casey \
		--data-urlencode "password=$password" "$address/login"
}
other_state() { docker inspect -f '{{.Id}} {{.State.Status}} {{.State.StartedAt}}' household-budget-other-1; }
refuses_other() { # running or stopped
	local before; before=$(other_state)
	if bash ../../deploy/install.sh </dev/null >"$WORK/out" 2>&1; then fail "should stop for a $1 setup in another folder"; fi
	check "stops for a $1 setup in another folder" grep -qx "from $WORK/other. Nothing was changed." "$WORK/out"
	check 'and leaves it alone' same "$(other_state)" "$before"
	check 'and makes no folder' test ! -e "$BUDGET_DIR"
}
PERSON='["Add a person now?","y"],["Username:","casey"],["Display name:","Casey"],["Password (hidden):","a long password"],["Password again:","a long password"],["Add another","n"]'

test_tailscale() {
	install -m 755 tailscale /usr/local/bin/tailscale
	export BUDGET_DIR=/opt/household-budget
	mkdir "$WORK/other"
	printf 'name: household-budget\nservices:\n  other:\n    image: %s:1\n    init: true\n    command: [sleep, infinity]\n' "$BUDGET_IMAGE" >"$WORK/other/compose.yml"
	(cd "$WORK/other" && docker compose up -d >/dev/null 2>&1)
	refuses_other running
	(cd "$WORK/other" && docker compose stop >/dev/null 2>&1)
	refuses_other stopped
	# The command that the message gives
	check 'the other setup can be removed' docker compose -p household-budget down

	echo "[[\"Choose 1 or 2\",\"\"],[\"Time zone\",\"Nowhere/Else\"],[\"Time zone\",\"America/Denver\"],$PERSON,[\"every Sunday\",\"y\"]]" >"$WORK/a"
	check 'installs' python3 answer.py "$WORK/a" bash ../../deploy/install.sh
	cd "$BUDGET_DIR"
	same_origin=https://box.example.ts.net:8443
	check 'leaves port 443 to what uses it' grep -qx "ORIGIN=$same_origin" .env
	check 'passes visitors on' grep -qx 'serve --bg --https=8443 http://127.0.0.1:3080' /tmp/tailscale-calls
	check 'keeps the settings private' same "$(stat -c '%a %u' .env)" '600 0'
	check 'keeps the data private' same "$(stat -c '%a %u' data)" '700 1000'
	check 'listens only on this computer' same "$(ss -Hltn 'sport = :3080' | awk '{print $4}')" 127.0.0.1:3080
	# A right password redirects a browser, and SvelteKit answers 303
	check 'signs in' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.5')" 303
	for _ in 1 2 3 4 5; do login http://127.0.0.1:3080 $same_origin wrong -H 'X-Forwarded-For: 100.64.0.6' >/dev/null; done
	check 'blocks one address' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.6')" 429
	check 'and not another' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.5')" 303
	sh -c "$(sed -n 's/^0 3 \* \* 0 root //p' /etc/cron.d/household-budget)"
	check 'the scheduled backup works' same "$(find backups -name 'budget-*.db' | wc -l)" 1

	secret=$(grep SESSION_SECRET .env)
	cd - >/dev/null
	echo '[["Continue?","y"],["Add a person now?","n"]]' >"$WORK/a"
	check 'can be run again' python3 answer.py "$WORK/a" bash ../../deploy/install.sh
	check 'and keeps the secret' same "$(grep SESSION_SECRET $BUDGET_DIR/.env)" "$secret"
	ln -s "$BUDGET_DIR" "$WORK/link"
	check 'knows its own folder through a link' env BUDGET_DIR="$WORK/link/" python3 answer.py "$WORK/a" bash ../../deploy/install.sh

	echo '=== Update'
	# Images that exist only here can't be downloaded, so this skips that part of update.sh
	sed 's/docker compose pull -q ||/true ||/' ../../deploy/update.sh >"$BUDGET_DIR/update.sh"
	sleep 1
	version=$(node -p "require('../../package.json').version" 2>/dev/null || sed -n 's/.*"version": "\(.*\)".*/\1/p' ../../package.json | head -1)
	printf 'FROM %s:1\nUSER root\nRUN sed -i "s/%s/1.99.0/" package.json\nUSER node\n' "$BUDGET_IMAGE" "$version" | docker build -q -t "$BUDGET_IMAGE:next" - >/dev/null
	docker tag "$BUDGET_IMAGE:1" "$BUDGET_IMAGE:before" && docker tag "$BUDGET_IMAGE:next" "$BUDGET_IMAGE:1"
	bash "$BUDGET_DIR/update.sh" | tee "$WORK/out"
	docker tag "$BUDGET_IMAGE:before" "$BUDGET_IMAGE:1"
	check 'updates' grep -q "Updated from $version to 1.99.0" "$WORK/out"
	check 'backs up first' same "$(find $BUDGET_DIR/backups -name 'budget-*.db' | wc -l)" 2
	check 'replaces its own files' cmp ../../deploy/update.sh "$BUDGET_DIR/update.sh"
	check 'keeps the people' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.5')" 303
	# The steps in docs/maintenance.md, as they are there
	cd "$BUDGET_DIR"
	backup=$(find backups -name 'budget-*.db' | sort | tail -1)
	docker compose exec -T app node -e "new (require('better-sqlite3'))('/data/budget.db').exec(\"delete from sessions; update users set username = 'gone'\")"
	check 'the budget changed after the backup' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.7')" 400
	sed -n '/^## Restore/,/^## /p' "$OLDPWD/../../docs/maintenance.md" | sed -n '/^ *```sh/,/^ *```/p' | grep -v '```' |
		sed "s#backups/budget-[0-9TZ-]*\.db#$backup#; s/sudo //" >"$WORK/restore"
	check 'the guide has the restore steps' grep -q 'install -m 600' "$WORK/restore"
	BUDGET_VERSION=1 bash -e "$WORK/restore" >/dev/null 2>&1
	check 'restores a backup' same "$(login http://127.0.0.1:3080 $same_origin 'a long password' -H 'X-Forwarded-For: 100.64.0.8')" 303
	cd - >/dev/null

	printf 'FROM %s:1\nCMD ["false"]\n' "$BUDGET_IMAGE" | docker build -q -t "$BUDGET_IMAGE:1" - >/dev/null
	sed 's/docker compose pull -q ||/true ||/' ../../deploy/update.sh >"$BUDGET_DIR/update.sh"
	sleep 1
	if bash "$BUDGET_DIR/update.sh" >"$WORK/out" 2>&1; then fail 'a broken version should stop the update'; fi
	check 'says how to go back' grep -q "BUDGET_VERSION=$version" "$WORK/out"
	docker tag "$BUDGET_IMAGE:before" "$BUDGET_IMAGE:1"
	(cd "$BUDGET_DIR" && docker compose down -v >/dev/null 2>&1)
	rm /etc/cron.d/household-budget
}

test_caddy() {
	export BUDGET_DIR=/opt/household-budget-caddy
	bind=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
	# Some of GitHub's computers already use port 443. The installer then asks for another.
	port=443 port_answer='' site_origin=https://budget.example.com
	if [[ -n $(ss -Hltn 'sport = :443') ]]; then
		echo 'Port 443 is taken here, by:' && ss -Hltnp 'sport = :443'
		port=8443 port_answer='["Which free port","8443"],' site_origin=https://budget.example.com:8443
	fi
	echo "[[\"Choose 1 or 2\",\"2\"],[\"Web address\",\"https://Budget\"],[\"Web address\",\"budget.example.com\"],[\"home network address\",\"8.8.8.8\"],[\"home network address\",\"$bind\"],${port_answer}[\"token (hidden)\",\"too-short\"],[\"token (hidden)\",\"not-a-real-token-0123456789-0123456789-01\"],[\"Time zone\",\"\"],$PERSON,[\"every Sunday\",\"n\"]]" >"$WORK/a"
	[[ -n $(timedatectl show -p Timezone --value 2>/dev/null) ]] || sed -i 's/"Time zone",""/"Time zone","Etc\/UTC"/' "$WORK/a"
	check 'installs, and refuses a public address' python3 answer.py "$WORK/a" bash ../../deploy/install.sh
	cd "$BUDGET_DIR"
	check 'accepts its own Caddyfile' docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile
	# A real certificate needs a real domain, so Caddy makes its own from here on
	sed -i '/^\ttls {/,/^\t}/c\	tls internal' Caddyfile
	docker compose restart caddy >/dev/null 2>&1
	site=(--connect-to "::$bind:")
	for _ in {1..30}; do curl -kfs "${site[@]}" "$site_origin/healthz" >/dev/null && break; sleep 1; done
	check 'signs in through Caddy' same "$(login "$site_origin" "$site_origin" 'a long password' "${site[@]}")" 303
	check 'has no other way in' same "$(ss -Hltn 'sport = :3080')" ''
	check 'is only on the home network address' same "$(ss -Hltn "sport = :$port" | awk '{print $4}')" "$bind:$port"
	for i in 1 2 3 4 5; do login "$site_origin" "$site_origin" wrong "${site[@]}" -H "X-Forwarded-For: 10.9.9.$i" >/dev/null; done
	check 'ignores a forged address' same "$(login "$site_origin" "$site_origin" 'a long password' "${site[@]}" -H 'X-Forwarded-For: 10.9.9.9')" 429
	docker compose down -v >/dev/null 2>&1
}

"test_$1"
echo 'All passed'
