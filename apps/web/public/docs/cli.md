# CLI

> Every dotsafe command and its main options.

Every command takes `--help`. Commands that work on variables take `-e <env>` for an environment other than the linked one.

## Vault

| Command | What it does |
| --- | --- |
| `dotsafe init [--path \| --bucket \| --webdav]` | Create a vault, or connect this Mac to an existing one |
| `dotsafe unlock [--for 8h]` | Keep the vault key in the keychain for a while |
| `dotsafe lock` | Forget the key cached by unlock |
| `dotsafe sync` | Exchange changes with the bucket now |
| `dotsafe backup [--to <dir>]` | Save a dated, still-encrypted copy (the last 10 are kept) |
| `dotsafe move [--path \| --bucket \| --webdav]` | Move the vault; the old copy stays until you delete it |

## Variables

| Command | What it does |
| --- | --- |
| `dotsafe link [name] [-e env]` | Link this directory to a project, creating it if needed |
| `dotsafe set KEY[=VALUE]…` | Set variables; a bare KEY asks for the value |
| `dotsafe get KEY` | Print a variable's value |
| `dotsafe list` | List variable names |
| `dotsafe unset KEY… [--hide]` | Delete variables, or hide inherited ones |
| `dotsafe inherit <parent> \| --none` | Inherit another environment's variables |
| `dotsafe run [--proxy] [--only A,B] -- <command>` | Run a command with the variables in its environment; through `dotsafe daemon` when this machine can't unlock by itself |
| `dotsafe import [file] [--from <tool>]` | Import a .env or JSON file, or from Doppler, Infisical, 1Password |
| `dotsafe export [-o file] [--force]` | Print .env lines, or write a gitignored, owner-only file |
| `dotsafe diff <env> [other] [--names]` | Compare two environments by name; values aren't shown |
| `dotsafe example [-o file] [--force]` | Print the names as a .env.example, or write one to commit |
| `dotsafe check [file] [--strict]` | Fail if a variable in .env.example isn't set |
| `dotsafe scan [paths] [--staged \| --install-hook]` | Find vault values in files before they're committed |

## Secrets

| Command | What it does |
| --- | --- |
| `dotsafe secret list` | Secrets with their age and where they're used |
| `dotsafe secret share KEY [--all]` | Turn a variable into a secret other environments can link to |
| `dotsafe secret link KEY SECRET` | Link a variable to an existing secret |
| `dotsafe secret unlink KEY` | Give a linked variable its own copy again |
| `dotsafe secret rotate SECRET [--generate \| --leaked \| --stdin]` | New value everywhere it's linked, through its provider if it has one |
| `dotsafe secret retire SECRET [--by-hand] [--force]` | Revoke the previous value; waits while a share that holds it is out of date, unless forced |
| `dotsafe secret rollback SECRET` | Go back to the previous value |
| `dotsafe secret history SECRET` | Versions and notes, never values |
| `dotsafe secret restore SECRET VERSION` | Make an earlier version current again |
| `dotsafe secret policy SECRET --every <days>` | How often it should be rotated |
| `dotsafe secret due` | Secrets due for rotation |
| `dotsafe secret queue [--rotate \| --dismiss]` | What to rotate after removing a device or revoking a share |
| `dotsafe secret provider SECRET --connection <name>` | Where new values come from |
| `dotsafe secret target add SECRET --connection <name>` | Where each new value is pushed |
| `dotsafe secret push SECRET` | Push the current value to every target now |

## Shares

Give a machine (CI, a server, a cloud agent) some environments with one token, never the vault key.

| Command | What it does |
| --- | --- |
| `dotsafe share setup --bucket --endpoint --public-url` | Set up the share bucket: S3-compatible, public-read with listing off. Checks it, unless `--no-check` |
| `dotsafe share create <name> -e <env>… [--only A,B] [--for 30d] [--lease-days 14]` | Seal the environments for a machine and print its token, once |
| `dotsafe share list` | Shares, and whether each one has the vault's current values |
| `dotsafe share push` | Push shares that are out of date now (writes do it on their own) |
| `dotsafe share revoke <name>` | Delete the snapshot and add what it could read to the rotation queue |
| `dotsafe share create <name> -e <env> --approve` | No standing snapshot: each run on the machine waits for your approval |
| `dotsafe share approve [--for once\|1h \| --deny \| --list]` | Answer runs waiting on approve shares (asks for the master password) |
| `dotsafe run --share [-e env] -- <command>` | On the machine: run with the share in `DOTSAFE_SHARE`. No vault or license needed there |
| `dotsafe daemon --share [--unattended] [--detach]` | On the machine: serve agents from the share, read-only. `--unattended` runs their commands without asking |
| `dotsafe approve --share` | Answer requests waiting in `dotsafe daemon --share`, with the token in `DOTSAFE_SHARE` |

There's no limit on how many shares you create. Only the device that creates one needs a license.

## Integrations

| Command | What it does |
| --- | --- |
| `dotsafe connect <service> [--set key=value]` | Connect a provider or deploy target |
| `dotsafe connections` | List connected accounts |
| `dotsafe reconnect <name>` | Give a connection a new admin token |
| `dotsafe disconnect <name>` | Remove a connection and its token |

## Agents

| Command | What it does |
| --- | --- |
| `dotsafe mcp` | The MCP server agents talk to |
| `dotsafe mcp setup` | How to add dotsafe to Claude Code, Cursor and others |
| `dotsafe daemon [--detach] [--for 8h]` | Keep the vault unlocked in memory for agents and [cron jobs](/docs/servers), without the app |
| `dotsafe approve [id] [--for once\|1h\|stop \| --deny \| --list]` | Answer commands waiting in the daemon (asks for the master password) |
| `dotsafe proxy list \| add \| remove` | Proxy profiles for more API keys |
| `dotsafe audit [--limit 30]` | What agents asked for, from every device, and what machines with shares ran |

## Devices and license

| Command | What it does |
| --- | --- |
| `dotsafe device list` | Devices that can open this vault |
| `dotsafe device remove <name>` | Remove one and switch the vault to a new key |
| `dotsafe license activate <key>` | Activate a license on this Mac |
| `dotsafe license status` | Show the license on this Mac |
| `dotsafe license remove` | Free this Mac's activation |

## Environment variables

| Variable | What it does |
| --- | --- |
| `DOTSAFE_PASSWORD` | The master password, for CI |
| `DOTSAFE_S3_ACCESS_KEY_ID`, `DOTSAFE_S3_SECRET_ACCESS_KEY` | Bucket credentials, instead of the keychain |
| `DOTSAFE_WEBDAV_PASSWORD` | The WebDAV password, instead of asking |
| `DOTSAFE_SHARE_BUCKET_ACCESS_KEY_ID`, `DOTSAFE_SHARE_BUCKET_SECRET_ACCESS_KEY` | The share bucket's write key, instead of the keychain |
| `DOTSAFE_SHARE` | A share's token, for `dotsafe run --share`, `daemon --share` and `approve --share` on a machine. It's kept out of the command's environment |
| `DOTSAFE_CONFIG_DIR` | Use another config folder, for testing |

> [!WARNING]
> Anything that can read the environment can read `DOTSAFE_PASSWORD`. On your own Mac, prefer `dotsafe unlock`.
