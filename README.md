# Household Budget

A self-hosted budget app for a household. Everyone shares one budget, on your own server, with no bank connection and no subscription.

<p>
  <img src="docs/images/month.png" width="260" alt="The month page: running total, surplus, and a pie chart of spending">
  <img src="docs/images/transactions.png" width="260" alt="The list of recent transactions">
  <img src="docs/images/year.png" width="260" alt="The year page: the surplus so far, and income and spending against the plan">
</p>

<p>
  <img src="docs/images/overview.png" width="800" alt="The overview on a computer: the month and the year side by side for each category, with charts beside them">
</p>

The figures are invented.

## What it does

- **Budget and actual, side by side.** Set an amount or a percent of income for each category, for the year or a single month.
- **One running total** of the money you have available, across checking accounts and cards. An audit checks it against your bank.
- **Quick entry on a phone.** Put it on the home screen, and it opens like an app.
- **The whole picture on a computer.** A wide window shows the month and the year together, and a table of transactions to sort and filter.
- **Expected transactions** for rent, subscriptions and paychecks, so you can see where the month will end.
- **Yours to keep.** The data is one SQLite file on your server, with weekly backups, and exports of the transactions as CSV or of the whole database.

It doesn't connect to banks, import statements, or work offline, and it shows US dollars only.

## Install

You need a computer that stays on, with Ubuntu 22.04 or newer, on an Intel, AMD or 64-bit ARM processor. Then choose how to reach the app. Neither way opens it to the internet.

|                         | [Tailscale](docs/setup-tailscale.md) | [Your own domain, with Caddy](docs/setup-caddy.md)         |
| ----------------------- | ------------------------------------ | ---------------------------------------------------------- |
| **Best for**            | Most people                          | People who already have a domain and a VPN                 |
| **You need**            | A free Tailscale account             | A domain with its DNS at Cloudflare                        |
| **On each phone**       | The Tailscale app                    | Nothing at home. A VPN app elsewhere                       |
| **Away from home**      | Works                                | Works through a VPN to your home network, which you set up |
| **Server in the cloud** | Works                                | Not supported                                              |

Read the guide for your choice first, because each has a few steps to do beforehand. Then, on the server:

```sh
curl -fsSLO https://github.com/leviticus01/household-budget/releases/latest/download/install.sh
sudo bash install.sh
```

It asks a few questions, installs Docker if you agree, starts the app and adds the first people.

## After that

- [Using the app](docs/using.md)
- [Looking after it](docs/maintenance.md): updates, people and passwords, backups, restoring, moving and removing
- [What changed in each version](CHANGELOG.md)
- [Security](SECURITY.md)

## Change the code

See [Development](docs/development.md) and [architecture.md](architecture.md), which holds the design and the reasons for it. It is built with SvelteKit and SQLite.

## License

[MIT](LICENSE)
