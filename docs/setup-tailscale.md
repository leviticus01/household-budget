# Set up with Tailscale

[Tailscale](https://tailscale.com) is a private network between your own devices. The app gets a secure address that only they can open, at home and away. You don't need a domain, and nothing on your router changes. The Personal plan is free for up to 6 people.

## Before you start

1. Create an account at [tailscale.com](https://tailscale.com).
2. Open the [DNS page](https://login.tailscale.com/admin/dns) of its admin console. Turn on **MagicDNS** if it is off, then **Enable HTTPS** under **HTTPS Certificates**.

The second step puts your server's name on a public list, as with every website's certificate. The list doesn't let anyone open the app. If the server's name says something private, [rename it](https://tailscale.com/kb/1098/machine-names) before you install.

## Install

On the server:

```sh
curl -fsSLO https://raw.githubusercontent.com/leviticus01/household-budget/main/deploy/install.sh
sudo bash install.sh
```

1. Choose **1** for Tailscale. If the server doesn't have it yet, the installer offers to install it, then shows an address to open so that you can connect the server to your account.
2. Check the time zone, and add each person.
3. Open the address it shows at the end, such as `https://server.tail1234.ts.net`, on a device that has Tailscale.

If something else already uses Tailscale's port 443 on that server, the app takes 8443 or 10443, and the address ends with that number.

## Keep the server connected

Tailscale signs a device out after 180 days unless you say otherwise. On the [Machines page](https://login.tailscale.com/admin/machines), open the menu beside the server and choose **Disable key expiry**. Otherwise the app stops being reachable one day, until you run `sudo tailscale up` on the server.

## Add phones and computers

1. Install the Tailscale app on the device and sign in.
2. For another person, [invite them](https://tailscale.com/kb/1371/invite-users) to your network first, so that they use their own account.
3. Open the app's address in the browser, and sign in with the username you made for them.
4. [Put it on the home screen](maintenance.md#put-it-on-a-phones-home-screen).

Everyone in your Tailscale network can reach the sign-in page. To limit that, use Tailscale's [access controls](https://tailscale.com/kb/1018/acls).

## Never use Funnel

`tailscale serve`, which the installer uses, keeps the app inside your network. `tailscale funnel` opens it to the whole internet, which this app isn't built for. See [Security](../SECURITY.md).

## If it doesn't open

- **Is Tailscale on, on that device?** Phones can switch it off to save power.
- **Is the server connected?** Run `sudo tailscale status`. If it says you are logged out, run `sudo tailscale up`.
- **Does Tailscale pass visitors on?** `sudo tailscale serve status` should show the address and `http://127.0.0.1:3080`. If it doesn't, run `sudo bash install.sh` again. It keeps your settings and data.
- **Is the app running?** Run `sudo docker compose ps` in `/opt/household-budget`. It should say `healthy`. If not, see `sudo docker compose logs app`.
- **The first visit can take up to a minute**, while Tailscale gets the certificate.
