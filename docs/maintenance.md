# Looking after it

Everything is in `/opt/household-budget` on the server. Run the commands below there, after:

```sh
cd /opt/household-budget
```

| What        | What it is                                                                   |
| ----------- | ---------------------------------------------------------------------------- |
| `.env`      | The settings, including secrets                                              |
| `data/`     | The budget. Never copy or open `budget.db` yourself while the app is running |
| `backups/`  | The newest 30 backups                                                        |
| Other files | Replaced by each update, so don't change them                                |

`data/` and `backups/` are private, so listing them needs `sudo`, as in `sudo ls backups`.

## Update

```sh
sudo ./update.sh
```

It backs up, downloads the newest version and restarts the app. If the backup or the download fails, it changes nothing. [CHANGELOG.md](../CHANGELOG.md) says what is new, and so does **What's new** in Menu.

Updates stay within one major version, such as 2.x.

### Move to a new major version

1. Read its notes in the [changelog](../CHANGELOG.md), in case it needs anything else done by hand.
2. Set `BUDGET_VERSION` in `.env` to its first number, such as `2`. This changes it from `1`:

   ```sh
   sudo sed -i 's/^BUDGET_VERSION=1$/BUDGET_VERSION=2/' .env
   ```

3. Run `sudo ./update.sh`.

### Go back to an earlier version

1. Set `BUDGET_VERSION` in `.env` to the version you want, such as `1.1.0`.
2. If the changelog says that a version since then **changes the database**, or you aren't sure, [restore](#restore) the backup that the update made. An older version doesn't notice a newer database, and may go wrong. Anything entered since that backup is lost.
3. Otherwise, run `sudo docker compose up -d --wait`.

Set `BUDGET_VERSION` back to the first number of the version, such as `2`, to get updates again.

## People

There is no sign-up page. Everyone you add shares the whole budget.

| To                           | Run                                                  |
| ---------------------------- | ---------------------------------------------------- |
| Add someone                  | `sudo docker compose exec app npm run user:create`   |
| See who can sign in          | `sudo docker compose exec app npm run user:list`     |
| Replace a forgotten password | `sudo docker compose exec app npm run user:password` |
| Delete someone               | `sudo docker compose exec app npm run user:delete`   |

- To change a password you know, use **Menu**, then **User**, in the app.
- Replacing or changing a password signs that person out on their other devices.
- Deleting someone keeps everything they entered, and no figure changes. Their name still shows on audits they saved. There is no undo, so back up first.
- The last person who can sign in can't be deleted.

## Put it on a phone's home screen

- **iPhone:** open the address in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the menu, then **Add to Home screen** or **Install**.

It opens like an app, under the name **Budget**. You may need to sign in once more inside it. It needs a connection to the server.

## Back up

```sh
sudo docker compose exec app npm run backup
```

The installer offers to do this every Sunday at 3:00, from `/etc/cron.d/household-budget`. The result of each is in `backup.log`. Look there now and then.

- Backups are named by UTC time, such as `budget-2027-01-05T083000Z.db`. Only the newest 30 are kept. Rename one to keep it for good.
- They hold your finances and password hashes, so keep them private.
- **They are on the same disk as the budget.** Copy them to another computer regularly. On the server, this puts the newest one in your own folder:

  ```sh
  sudo sh -c 'install -m 600 -o "$SUDO_USER" "$(ls -t backups/budget-*.db | head -1)" "$(getent passwd "$SUDO_USER" | cut -d: -f6)"'
  ```

  Then fetch it from the other computer: `scp 'USER@SERVER:budget-*.db' .`

  Without a terminal, **Menu**, then **Export database**, downloads a copy to the device you are using. It holds everything except passwords.

## Restore

1. List the backups with `sudo ls backups`, and choose one.
2. If the app still runs, back up once more, in case you change your mind.
3. Stop the app, and move the current budget aside. All of its files must go, or they can damage the restored one:

   ```sh
   sudo docker compose down
   sudo mkdir -p replaced
   sudo sh -c 'mv data/budget.db* replaced/'
   ```

4. Put the backup in its place, with its own name in this command, and start the app:

   ```sh
   sudo install -m 600 -o 1000 -g 1000 backups/budget-2027-01-05T083000Z.db data/budget.db
   sudo docker compose up -d --wait
   ```

   To restore a file from **Export database**, copy it to the server and use its path instead. Passwords aren't in it, so then set one for each person: `sudo docker compose exec app npm run user:password`.

5. Check the figures, then delete the `replaced` folder with `sudo rm -r replaced`.

## Move to another server

1. On the old server, back up, copy the newest backup to the new server, and run `sudo docker compose down` so that nothing more is entered there.
2. On the new server, install the app, and answer **n** when it asks to add a person.
3. [Restore](#restore) the backup there. The usernames and passwords come with it.
4. With your own domain, point the DNS record at the new server. With Tailscale the address changes, so tell everyone the new one.
5. Keep the old server's data until you trust the new one.

## Remove it

This deletes the budget and its backups. Copy a backup somewhere else first if you might want it.

```sh
sudo docker compose down -v
cd / && sudo rm -r /opt/household-budget
sudo rm -f /etc/cron.d/household-budget
```

With Tailscale, also run `sudo tailscale serve --https=443 off`, or with 8443 or 10443 if the address ended with that.
