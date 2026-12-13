# Best Doppler alternatives in 2027

> Seven Doppler alternatives compared: dotsafe, Infisical, 1Password, Bitwarden Secrets Manager, HashiCorp Vault, dotenvx and SOPS. Our pick is dotsafe, for developers who want Doppler's `run` workflow without a hosted service. Where each keeps your secrets, what it costs, how AI agents get keys, and how to move off Doppler.

Doppler is a good hosted secrets service, and for many teams it's the right one. People look for an alternative for a few reasons: per-user pricing that grows with the team, secrets that live on someone else's servers, an MCP server that can hand values to AI agents, or simply wanting something that works offline.

> [!TIP]
> **Our pick: dotsafe.** It keeps Doppler's `run` workflow, with projects and environments, but your secrets stay encrypted on your Mac and sync through storage you already own. There's no server holding them, it works offline, AI agents never get a value, and it's $49 once instead of a monthly bill per user. If your team needs roles, SSO and change requests, Infisical is the better fit.

This post compares seven alternatives on those points. We make dotsafe, so read this knowing that. Each section says who a tool suits, dotsafe included, and every claim about another product links to its own docs, checked on the dates at the bottom.

## At a glance

| | Where secrets live | Server can decrypt | Run your app | Price |
| --- | --- | --- | --- | --- |
| **dotsafe (our pick)** | Encrypted on your Mac, synced through storage you own | No server | `dotsafe run -- npm run dev` | $49 once, 2 computers |
| Doppler | Doppler's cloud | Yes | `doppler run -- npm run dev` | Free for 3 users, then $8 a user; Team $21 a user |
| Infisical | Infisical Cloud, or a server you host | Yes | `infisical sm run -- npm run dev` | Free for 5 identities; Pro $20 an identity |
| 1Password | Your 1Password cloud account | No (end to end) | `op run --environment <id> -- npm run dev` | From $3.99 a month; Business $8.99 a user |
| Bitwarden Secrets Manager | Bitwarden's cloud, or self-hosted on Enterprise | No (end to end) | `bws run -- 'npm run dev'` | Free for 2 users; Teams $6, Enterprise $12 a user |
| HashiCorp Vault | A Vault server you run, or HCP | Yes, once unsealed | Vault Agent, or `vault kv get` | Community edition free to self-host |
| dotenvx | Encrypted `.env` files in git | No server | `dotenvx run -- npm run dev` | Free; Armor from $5 a month |
| SOPS | Encrypted files in git | No server | `sops exec-env secrets.enc.yaml 'npm run dev'` | Free |

Monthly prices are per month, billed yearly where the vendor bills that way.

## dotsafe: our pick

**Best for:** developers who want Doppler's `run` workflow without a hosted service, and who use AI coding agents.

dotsafe keeps secrets in a vault encrypted on your Mac, with projects, environments that inherit from each other, and references between variables. It syncs through storage you already own: iCloud Drive, Google Drive, Dropbox, an S3 or R2 bucket, or WebDAV. There's no dotsafe server holding your vault, and every Mac keeps an encrypted copy, so it works offline.

Agents such as Claude Code, Cursor and Codex see variable names through its MCP server and ask to run commands. You approve each one, with Touch ID on a Mac, and values never reach the agent. Output comes back with secrets replaced by `[dotsafe:NAME]`, and OpenAI and Anthropic keys go through a local proxy, so the command never holds them. It also rotates OpenAI, Cloudflare and AWS keys and pushes the new value to Vercel, Cloudflare Workers and other targets.

Switching takes one command, `dotsafe import --from doppler` (see [Moving off Doppler](#moving-off-doppler)).

**Where it falls short:** one person per license, with no team sharing yet. macOS and Linux only. If your team needs roles, SSO and change requests, Infisical or Doppler itself fits better. [dotsafe vs Doppler](/alternatives/doppler).

## Which kind of alternative do you want?

Doppler alternatives fall into three groups. Pick the group first:

1. **No service at all**: a local encrypted vault (dotsafe), or encrypted files in git (dotenvx, SOPS).
2. **Another hosted service**, with team features and syncs: Infisical, 1Password, Bitwarden Secrets Manager.
3. **Infrastructure you run**: HashiCorp Vault, or Infisical self-hosted.

## Infisical

**Best for:** teams that want Doppler's model, open source, with the option to self-host.

Infisical is the closest match to Doppler: projects, environments, a CLI that injects secrets, access controls, SSO, SCIM, approvals and audit logs. It's MIT licensed apart from enterprise features, and you can use Infisical Cloud or run your own server. Either way the server decrypts secrets to answer requests. Its MCP server returns values unless you turn on masking, and Agent Vault proxies credentials so agents don't hold them.

**Where it falls short:** someone still runs a server that can read your secrets, either Infisical or you. Paid plans are per identity. [dotsafe vs Infisical](/alternatives/infisical).

## 1Password

**Best for:** people and teams who already use 1Password.

1Password keeps developer secrets next to your passwords, end to end encrypted, so 1Password itself can't read them. Environments group variables per project, `op run` injects them, and the Environments MCP server shows agents names only, never values. You need an account and the desktop app.

**Where it falls short:** it's a subscription, closed source, and `op run` gives the process real values. [dotsafe vs 1Password](/alternatives/1password).

## Bitwarden Secrets Manager

**Best for:** teams on Bitwarden who want end to end encryption at a lower per-user price.

Bitwarden Secrets Manager is end to end encrypted, with projects, machine accounts that see only what you give them, and `bws run` for commands. Self-hosting is available on Enterprise.

**Where it falls short:** there's no approval or masking step for agents: a process gets every value its machine account can reach. [dotsafe vs Bitwarden](/alternatives/bitwarden-secrets-manager).

## HashiCorp Vault

**Best for:** companies that need secrets infrastructure: dynamic credentials, policies, audit devices.

Vault does far more than Doppler, and asks far more of you: a server, unsealing, storage and upgrades. It's under the Business Source License since 1.15; OpenBao is the MPL 2.0 fork.

**Where it falls short:** it's a lot to run for one developer's app secrets. [dotsafe vs Vault](/alternatives/hashicorp-vault).

## dotenvx

**Best for:** keeping a `.env` workflow, with the values encrypted and committed.

dotenvx encrypts each value in your `.env` and keeps the private key in `.env.keys`, your keychain or its paid Armor service. There's no service to sign up for, and it runs on Windows too.

**Where it falls short:** whoever has the key can decrypt every value, and `dotenvx run` hands the process real values. [dotsafe vs dotenvx](/alternatives/dotenvx).

## SOPS

**Best for:** infrastructure teams that already use age, PGP or a cloud KMS.

SOPS encrypts the values in YAML, JSON and `.env` files so you can commit them, unlocked by age or PGP keys or a cloud KMS. It's free and MPL 2.0.

**Where it falls short:** key names stay in cleartext, and there are no controls for AI agents. [dotsafe vs SOPS](/alternatives/sops).

## How to choose

- **You want Doppler's workflow without a hosted service, or you use AI coding agents:** dotsafe.
- **Your team needs roles, SSO and approvals, and might self-host:** Infisical.
- **You already pay for 1Password or Bitwarden:** their secrets features.
- **You need dynamic credentials and policies across a company:** HashiCorp Vault.
- **You want encrypted files in git, for free:** dotenvx or SOPS.

## Moving off Doppler

With most alternatives, you export each config with `doppler secrets download --no-file --format=json` and import the result. dotsafe runs that for you and reads straight from the Doppler CLI, for the project and config set up in your directory:

```bash
dotsafe import --from doppler
```

Then replace `doppler run --` with `dotsafe run --` in your scripts. See [Import and export](/docs/import-export).

## Sources

Product details checked on November 5, 2026 (SOPS on November 11, 2026), from each vendor's own pages:

- Doppler: [pricing](https://www.doppler.com/pricing), [security fact sheet](https://docs.doppler.com/docs/security-fact-sheet), [CLI](https://docs.doppler.com/docs/cli) (`secrets download` rechecked December 13, 2026), [MCP server](https://docs.doppler.com/docs/mcp)
- Infisical: [pricing](https://infisical.com/pricing), [security](https://infisical.com/docs/internals/security), [Agent Vault](https://infisical.com/docs/documentation/platform/agent-vault/overview), [license](https://github.com/Infisical/infisical/blob/main/LICENSE)
- 1Password: [business pricing](https://1password.com/pricing/business), [personal pricing](https://1password.com/pricing/password-manager), [Environments](https://www.1password.dev/environments), [Environments MCP server](https://www.1password.dev/environments/mcp-server)
- Bitwarden: [Secrets Manager](https://bitwarden.com/products/secrets-manager/), [business pricing](https://bitwarden.com/pricing/business/), [CLI](https://bitwarden.com/help/secrets-manager-cli/)
- HashiCorp Vault: [license](https://github.com/hashicorp/vault/blob/main/LICENSE), [OpenBao](https://openbao.org), [seal/unseal](https://developer.hashicorp.com/vault/docs/concepts/seal)
- dotenvx: [dotenvx.com](https://dotenvx.com), [pricing](https://dotenvx.com/pricing), [Armor](https://dotenvx.com/armor)
- SOPS: [documentation](https://getsops.io/docs/), [security model](https://getsops.io/docs/security/)
