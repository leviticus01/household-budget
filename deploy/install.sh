#!/usr/bin/env bash
# Installs Household Budget on an Ubuntu server. Run it with: sudo bash install.sh
# It asks before it installs anything else, and can be run again if it stops partway.
set -euo pipefail

IMAGE=${BUDGET_IMAGE:-ghcr.io/leviticus01/household-budget}
VERSION=${BUDGET_VERSION:-2}
DIR=${BUDGET_DIR:-/opt/household-budget}
CRON_FILE=/etc/cron.d/household-budget

say() { printf '\n%s\n' "$*"; }
warn() { printf '\nWarning: %s\n' "$*" >&2; }
die() {
	printf '\nStopped: %s\n' "$*" >&2
	exit 1
}

# ask VARIABLE "Question" [default]
ask() {
	local answer=''
	while [[ -z $answer ]]; do
		read -r -p "$2${3:+ [$3]}: " answer || die 'The input ended before every question was answered.'
		answer=${answer:-${3:-}}
	done
	printf -v "$1" '%s' "$answer"
}

# yes "Question" y|n, where the second is the answer to an empty line
yes() {
	local answer hint='y/N'
	[[ $2 == y ]] && hint='Y/n'
	read -r -p "$1 [$hint]: " answer || die 'The input ended before every question was answered.'
	[[ ${answer:-$2} == [Yy]* ]]
}

setting() { sed -n "s/^$1=//p" "$DIR/.env"; }
port_in_use() { [[ -n $(ss -Hltn "sport = :$1") ]]; }

# Only addresses that the internet can't reach: home networks and VPNs
is_private_address() {
	local a b c d part
	[[ $1 =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] || return 1
	a=$((10#${BASH_REMATCH[1]})) b=$((10#${BASH_REMATCH[2]}))
	c=$((10#${BASH_REMATCH[3]})) d=$((10#${BASH_REMATCH[4]}))
	for part in "$a" "$b" "$c" "$d"; do ((part <= 255)) || return 1; done
	((a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168) || (a == 100 && b >= 64 && b <= 127)))
}

# The app's image has Node, so the server needs nothing extra to read Tailscale's answers
read_json() { docker run --rm -i --network none --entrypoint node "$IMAGE:$VERSION" -e "
	const d = JSON.parse(require('fs').readFileSync(0, 'utf8') || '{}') ?? {};
	console.log($1);"; }

check_docker() {
	if ! command -v docker >/dev/null; then
		say 'Docker is needed to run the app, and is not installed.'
		yes "Install it now with Docker's own script, from get.docker.com?" y ||
			die 'Install Docker first, from https://docs.docker.com/engine/install/ubuntu/, then run this again.'
		local script
		script=$(mktemp)
		curl -fsSL https://get.docker.com -o "$script"
		sh "$script"
		rm -f "$script"
	fi
	docker info >/dev/null 2>&1 || die "Docker is installed but isn't running. Try: sudo systemctl start docker"
	local version
	version=$(docker compose version --short 2>/dev/null) || die 'Docker Compose is missing. Install docker-compose-plugin.'
	version=${version#v}
	[[ $(printf '%s\n' 2.24.4 "$version" | sort -V | head -1) == 2.24.4 ]] ||
		die "Docker Compose is $version, and 2.24.4 or newer is needed. Update Docker, then run this again."
}

# Docker tells setups apart by project name, which compose.yml sets. Another folder's containers with
# the same name would be replaced by this app, so this stops before that.
check_other_setup() {
	local list id folder
	list=$(docker ps -a --filter label=com.docker.compose.project=household-budget \
		--format '{{.ID}} {{.Label "com.docker.compose.project.working_dir"}}') ||
		die "Couldn't list Docker's containers."
	while read -r id folder; do
		[[ -n $id ]] || continue
		[[ -z $folder || $(readlink -m -- "$folder") != "$(readlink -m -- "$DIR")" ]] || continue
		die "Household Budget, or another app with the same Docker project name, is already set up
from ${folder:-another folder}. Nothing was changed.

To keep using it, leave it as it is and update it the way it was set up.

To replace it, back it up first and copy the backup somewhere safe. Then remove only its containers
with \"sudo docker compose -p household-budget down\", and run this again. Don't add -v, and keep its
folder: the budget is in there. The new app starts with an empty budget unless you restore the backup."
	done <<<"$list"
}

get_files() {
	say 'Downloading the app...'
	docker pull -q "$IMAGE:$VERSION" || docker image inspect "$IMAGE:$VERSION" >/dev/null 2>&1 ||
		die "Couldn't download $IMAGE:$VERSION. Check the internet connection."
	mkdir -p "$DIR"
	# From the image, so that the files always match the app
	docker run --rm --network none --entrypoint tar "$IMAGE:$VERSION" -C /app/deploy -cf - \
		compose.yml compose.caddy.yml Caddyfile update.sh | tar -xf - -C "$DIR" --no-same-owner
	# The app runs as user 1000 in its container
	install -d -m 700 -o 1000 -g 1000 "$DIR/data" "$DIR/backups"
}

choose_tailscale() {
	if ! command -v tailscale >/dev/null; then
		yes "Tailscale is not installed. Install it now with Tailscale's own script, from tailscale.com?" y ||
			die 'Install Tailscale first, from https://tailscale.com/download/linux, then run this again.'
		local script
		script=$(mktemp)
		curl -fsSL https://tailscale.com/install.sh -o "$script"
		sh "$script"
		rm -f "$script"
	fi
	if [[ $(tailscale status --json 2>/dev/null | read_json "d.BackendState ?? ''") != Running ]]; then
		say 'Connect this server to your Tailscale account: open the address below in any browser.'
		tailscale up
	fi

	local name
	name=$(tailscale status --json | read_json "(d.CertDomains ?? [])[0] ?? ''")
	while [[ -z $name ]]; do
		say 'Tailscale needs two switches for a secure address. Open https://login.tailscale.com/admin/dns and turn on:
  1. MagicDNS
  2. HTTPS Certificates'
		yes 'Have you turned on both?' y || die 'Turn them on, then run this again.'
		sleep 2
		name=$(tailscale status --json | read_json "(d.CertDomains ?? [])[0] ?? ''")
	done

	# Something else may already use an address here, and must keep it
	local port used
	used=$(tailscale serve status --json | read_json "[...Object.keys(d.TCP ?? {}),
		...Object.keys(d.AllowFunnel ?? {}).map((host) => host.split(':').pop())].join(' ')")
	for port in 443 8443 10443 ''; do
		[[ -n $port ]] || die 'Tailscale already serves something else on ports 443, 8443 and 10443.'
		[[ " $used " == *" $port "* ]] || break
	done
	ORIGIN=https://$name
	[[ $port == 443 ]] || ORIGIN+=:$port

	APP_PORT=3080
	while port_in_use "$APP_PORT"; do
		ask APP_PORT "Another program uses port $APP_PORT. Which free port may the app use on this server?"
		[[ $APP_PORT =~ ^[0-9]{4,5}$ ]] && ((10#$APP_PORT >= 1024 && 10#$APP_PORT <= 65535)) || APP_PORT=3080
	done
	EXTRA="APP_PORT=$APP_PORT"
	COMPOSE_FILES=compose.yml
}

choose_caddy() {
	say "You need a domain whose DNS is at Cloudflare, and there:
  1. An A record, such as budget.example.com, that points to this server's home network address, set to
     \"DNS only\" (gray cloud).
  2. An API token with Zone: Read and DNS: Edit, limited to that domain."
	local address bind port token=''
	while true; do
		ask address 'Web address, such as budget.example.com'
		address=${address#https://}
		address=${address%/}
		[[ $address =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] && break
		echo 'Enter only the name, in lowercase letters.'
	done
	while true; do
		ask bind "This server's home network address" "$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')"
		is_private_address "$bind" || {
			echo "That isn't a private address, such as 192.168.1.10. The app must not be open to the internet."
			echo 'On a server without a home network, stop with Ctrl+C and choose Tailscale instead.'
			continue
		}
		[[ $(ip -4 -o addr show) == *" $bind/"* ]] && break
		echo 'This server has no such address.'
	done
	port=443
	while port_in_use "$port"; do
		ask port "Another program uses port $port. Which free port should people use, such as 8443?"
		[[ $port =~ ^[0-9]{3,5}$ ]] && ((10#$port <= 65535)) || port=443
	done
	while true; do
		read -rs -p 'Cloudflare API token (hidden): ' token || die 'The input ended before every question was answered.'
		echo
		# The same rule as Caddy's plugin, which doesn't start with any other, and shows it in the log
		[[ $token =~ ^([A-Za-z0-9_-]{35,50}|cf(ut|at)_[A-Za-z0-9_-]{32,256})$ ]] && break
		echo "That doesn't look like a Cloudflare API token. Copy it again, without spaces or quotes."
	done
	ORIGIN=https://$address
	[[ $port == 443 ]] || ORIGIN+=:$port
	EXTRA="SITE_ADDRESS=$address
HOST_BIND=$bind
HOST_PORT=$port
CLOUDFLARE_API_TOKEN=$token"
	COMPOSE_FILES=compose.yml:compose.caddy.yml
}

choose_settings() {
	say 'How should people reach the app? Neither way opens it to the internet.
  1. Tailscale: free for up to 6 people, and needs no domain. Each phone and computer gets the Tailscale app.
  2. Your own domain, through Caddy: works on the home network, and elsewhere through a VPN you run.'
	local way TIME_ZONE time_zone
	while true; do
		ask way 'Choose 1 or 2' 1
		case $way in
			1) choose_tailscale && break ;;
			2) choose_caddy && break ;;
		esac
	done

	time_zone=$(timedatectl show -p Timezone --value 2>/dev/null || cat /etc/timezone 2>/dev/null || true)
	while true; do
		ask TIME_ZONE 'Time zone, which decides when a new day starts' "$time_zone"
		TZ=$TIME_ZONE docker run --rm --network none -e TZ --entrypoint node "$IMAGE:$VERSION" \
			-e "new Intl.DateTimeFormat('en-US', { timeZone: process.env.TZ })" 2>/dev/null && break
		echo 'Use a name such as America/Chicago.'
	done

	local file
	file=$(mktemp "$DIR/.env.XXXXXX")
	cat >"$file" <<END
# Made by install.sh. Holds secrets: never share it. After a change, run: sudo docker compose up -d --wait

# The version to run. 2 means the newest 2.x, and 2.0.1 means exactly that one.
BUDGET_IMAGE=$IMAGE
BUDGET_VERSION=$VERSION
COMPOSE_FILE=$COMPOSE_FILES

# Changing this signs everyone out
SESSION_SECRET=$(openssl rand -hex 32)

# Exactly the address people type
ORIGIN=$ORIGIN
TZ=$TIME_ZONE
$EXTRA
END
	chmod 600 "$file"
	mv "$file" "$DIR/.env"
}

connect() {
	ORIGIN=$(setting ORIGIN)
	if [[ $(setting COMPOSE_FILE) == *caddy* ]]; then
		say 'Waiting for the certificate, which can take a few minutes...'
	else
		local port=${ORIGIN##*:}
		[[ $port =~ ^[0-9]+$ ]] || port=443
		tailscale serve --bg --https="$port" "http://127.0.0.1:$(setting APP_PORT)"
		say 'Checking the address...'
	fi
	local try bind
	bind=$(setting HOST_BIND)
	for ((try = 0; try < ${BUDGET_WAIT:-60}; try++)); do
		if [[ -n $bind ]]; then
			# Straight to this server, in case its own DNS refuses names with home network addresses
			curl -fsS -m 5 --connect-to "::$bind:" "$ORIGIN/healthz" >/dev/null 2>&1 && return
		else
			curl -fsS -m 5 "$ORIGIN/healthz" >/dev/null 2>&1 && return
		fi
		sleep 3
	done
	warn "$ORIGIN doesn't answer yet. The app itself is running."
	if [[ -n $bind ]]; then
		echo "Look for the reason with: cd $DIR && sudo docker compose logs caddy"
	else
		echo 'Look for the reason with: sudo tailscale serve status'
	fi
}

add_people() {
	local terminal=()
	[[ -t 0 ]] || terminal=(-T)
	say 'Each person needs a username and a password of at least 8 characters.'
	local question='Add a person now?'
	while yes "$question" y; do
		if docker compose exec "${terminal[@]}" app npm run -s user:create; then
			question='Add another person?'
		else
			question='Try again?'
		fi
	done
}

schedule_backups() {
	[[ ! -e $CRON_FILE ]] || return 0
	say "Backups go to $DIR/backups, which keeps the newest 30. That is the same disk as the budget, so
copy them somewhere else now and then."
	yes 'Back up every Sunday at 3:00?' y || return 0
	cat >"$CRON_FILE" <<END
# Weekly backup of Household Budget. Made by its install.sh.
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 3 * * 0 root cd $DIR && docker compose exec -T app npm run -s backup >> $DIR/backup.log 2>&1
END
	chmod 644 "$CRON_FILE"
	command -v cron >/dev/null || warn 'cron is not installed, so no backup will run. Install it with: sudo apt install cron'
}

main() {
	[[ $(uname -s) == Linux ]] || die 'This runs on the server, which must use Linux.'
	((EUID == 0)) || die 'Run it with sudo: sudo bash install.sh'
	[[ $DIR =~ ^/[A-Za-z0-9._/-]+$ ]] || die "$DIR can't be used as the folder."
	local tool
	for tool in curl openssl ss ip; do
		command -v "$tool" >/dev/null || die "$tool is missing. Run: sudo apt install curl openssl iproute2"
	done
	umask 022

	check_docker
	check_other_setup
	if [[ -e $DIR/.env ]]; then
		say "Continuing with the settings in $DIR/.env. To update the app instead, run: sudo $DIR/update.sh"
		yes 'Continue?' y || exit 0
		IMAGE=$(setting BUDGET_IMAGE)
		VERSION=$(setting BUDGET_VERSION)
		get_files
	else
		[[ ! -e $DIR/data/budget.db ]] ||
			warn "There is already a budget in $DIR/data. The app will use it, and make any database changes it needs."
		get_files
		choose_settings
	fi

	cd "$DIR"
	say 'Starting the app...'
	docker compose up -d --wait || die "The app didn't start. See why with: cd $DIR && sudo docker compose logs"
	connect
	add_people
	schedule_backups

	say "Done. Open $ORIGIN and sign in.

  Update:        sudo $DIR/update.sh
  Add a person:  cd $DIR && sudo docker compose exec app npm run user:create
  Back up now:   cd $DIR && sudo docker compose exec app npm run backup"
	if [[ -z $(setting HOST_BIND) ]]; then
		echo '
Each phone and computer needs the Tailscale app, signed in to your Tailscale network. To keep this
server connected for more than 180 days, open https://login.tailscale.com/admin/machines, and choose
"Disable key expiry" in the menu beside it. Never use
"tailscale funnel" for this app: it would open it to the internet.'
	fi
}

# Read to the end before starting, so a partial download does nothing
main "$@"
