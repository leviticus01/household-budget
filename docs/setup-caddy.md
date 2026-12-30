# Set up with your own domain and Caddy

[Caddy](https://caddyserver.com) gives the app a secure address on your own domain, such as `https://budget.example.com`. The address leads to the server's home network address, so it works at home, and elsewhere only through a VPN to your home network. Your router needs no open port, and must never have one for this.

If you don't have a domain or a VPN already, [Tailscale](setup-tailscale.md) is less work.

## Before you start

1. **A fixed address for the server.** Reserve one in your router's settings, such as `192.168.1.10`. `ip -4 addr` on the server shows the current one.
2. **A domain with its DNS at [Cloudflare](https://www.cloudflare.com).** The domain can be registered anywhere, and the free plan is enough.
3. **A DNS record.** In Cloudflare, open the domain, then **DNS**, and add:

   | Type | Name     | IPv4 address         | Proxy status               |
   | ---- | -------- | -------------------- | -------------------------- |
   | A    | `budget` | The server's address | **DNS only**, a gray cloud |

   Cloudflare can't reach a home network address, so the orange cloud doesn't work here.

4. **An API token.** In Cloudflare, open **My Profile**, then **API Tokens**, and create a custom token:
   - **Permissions:** Zone, Zone, Read. Then Zone, DNS, Edit.
   - **Zone Resources:** Include, Specific zone, and your domain.

   Copy it, because Cloudflare shows it only once. Caddy uses it to prove that the domain is yours, now and at each renewal, so don't give it an end date.

## Install

On the server:

```sh
curl -fsSLO https://raw.githubusercontent.com/leviticus01/household-budget/main/deploy/install.sh
sudo bash install.sh
```

1. Choose **2** for your own domain.
2. Enter the web address, the server's home network address and the token. The token stays hidden as you paste it.
3. Check the time zone. The certificate can then take a few minutes.
4. Add each person, then open the address.

If another program on the server uses port 443, the installer asks for a different one, such as 8443. The address then ends with it: `https://budget.example.com:8443`.

## Away from home

You need a VPN that leads into your home network. Many routers have one built in, often WireGuard. This app doesn't set it up. Whichever you use:

- The VPN must cover the server's address. In WireGuard that is **Allowed IPs**: `192.168.1.0/24` covers a home network that uses those addresses, and `0.0.0.0/0` covers everything.
- Give each device its own VPN profile, so that you can remove a lost one.

## If it doesn't open

- **The certificate:** run `sudo docker compose logs caddy` in `/opt/household-budget`, and look for `certificate obtained successfully`. An error that mentions Cloudflare usually means the token lacks one of the two permissions, or is for another domain. To replace it, change `CLOUDFLARE_API_TOKEN` in `.env`, then run `sudo docker compose up -d --wait`.
- **The address isn't found:** some routers and DNS services refuse names that lead to a home network address. Look for a setting about DNS rebinding and allow your domain, or use another DNS server.
- **The server's address changed:** correct the record in Cloudflare and `HOST_BIND` in `.env`, then run `sudo docker compose up -d --wait`.
- **Only the VPN fails:** check that it covers the server's address. If you are on someone else's Wi-Fi, their network may use the same addresses as yours. Try mobile data.
- **Is the app running?** `sudo docker compose ps` should say `healthy`. If not, see `sudo docker compose logs app`.
