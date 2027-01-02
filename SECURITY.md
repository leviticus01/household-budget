# Security

## Keep it off the internet

The app is made for a private network: Tailscale, or your home network and a VPN. Don't open a router port to it, use `tailscale funnel`, or put it behind a public tunnel. It has no two-step sign-in, and its limit on failed sign-ins counts each address separately, so someone with many addresses could keep guessing.

## What it does

- Passwords are hashed with argon2id. Sessions are random tokens in HTTP-only cookies, and the database holds only a keyed hash of each.
- It refuses to start without HTTPS, except on `localhost`.
- After 5 failed sign-ins within 15 minutes, that username is refused from that address for 15 minutes.
- The container runs without root, extra privileges or a writable file system, apart from its data and backups.
- It sends nothing to anyone. The server downloads new versions only when you run the update.

**Export database** asks for the password again, and the file it downloads holds no passwords or sessions.

The database, its backups and exported copies aren't encrypted. Anyone with administrator access to the server can read them, and everyone who can sign in sees the whole budget.

## Supported versions

Only the newest version gets fixes. Update with `sudo /opt/household-budget/update.sh`.

## Report a problem

Please don't open a public issue. Use **Report a vulnerability** under this repository's **Security** tab, and say how to reproduce it. One person maintains this in their spare time, so a reply can take a week or two.
