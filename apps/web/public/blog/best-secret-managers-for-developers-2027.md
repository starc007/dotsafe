# Best secret managers for developers in 2027

> Nine secret managers compared on where secrets live, how you run your app, AI agent access and price. Our pick is dotsafe: a local vault, no server, $49 once.

Every app needs API keys and database URLs, and most developers start with a `.env` file. It works until it leaks: into a commit, a chat message, a screenshot, or an AI coding agent that can read every file in your repo.

A secret manager fixes that, but "secret manager" covers very different tools: hosted services, servers you run, end to end encrypted password managers, encrypted files in git, and local vaults. This post compares nine of them on what matters day to day for a developer.

> [!TIP]
> **Our pick: dotsafe.** Your secrets stay in a vault encrypted on your Mac or Linux machine, synced through storage you already own, with no server to run and nothing secret in your repo. `dotsafe run -- npm run dev` gives your app its variables, AI coding agents see names but never values, and it's $49 once. If your team needs one hosted source of truth with roles and SSO, Doppler or Infisical fits better.

We make dotsafe, one of the tools below, so read this knowing that. Each section says who a tool suits and where it falls short, dotsafe included, and every claim about another product links to its own pages, checked on the dates at the bottom.

## What to look for

- **Where secrets live.** On your device, in a vendor's cloud, on a server you run, or in your git repo. This decides who can read them and what happens when you're offline.
- **Who can decrypt.** Some services decrypt on their servers to answer requests. End to end encrypted tools and local vaults keep the keys on your devices.
- **How you run your app.** Most tools wrap your command (`<tool> run -- npm run dev`) so the app gets environment variables and nothing is written to disk.
- **What AI agents can see.** Coding agents run your tests and dev servers. Some secret managers hand them values through an MCP server; others show names only.
- **Price and team features.** Per-user subscriptions, per-secret cloud pricing, one-time licenses and free tools all appear below.

## At a glance

| | Where secrets live | Run your app | AI agents | Price |
| --- | --- | --- | --- | --- |
| **dotsafe (our pick)** | Encrypted on your machine, synced through storage you own | `dotsafe run -- npm run dev` | Names only; you approve each command | $49 once, 2 computers |
| Doppler | Doppler's cloud | `doppler run -- npm run dev` | Its MCP server can read values | Free for 3 users, then $8 a user; Team $21 a user |
| Infisical | Infisical Cloud, or a server you host | `infisical sm run -- npm run dev` | Values unless masked; Agent Vault keeps keys from agents | Free for 5 identities; Pro $20 an identity |
| 1Password | Your 1Password account, end to end encrypted | `op run --env-file=.env -- npm run dev` | Its Environments MCP server shows names only | From $3.99 a month; Business $8.99 a user |
| Bitwarden Secrets Manager | Bitwarden's cloud, end to end encrypted | `bws run -- 'npm run dev'` | Scoped by machine accounts | Free for 2 users; Teams $6, Enterprise $12 a user |
| HashiCorp Vault | A Vault server you run, or HCP | Vault Agent, or `vault kv get` | Its MCP server can read and write | Community edition free to self-host |
| AWS Secrets Manager | Your AWS account | The AWS SDK or CLI | Whatever the IAM role allows | $0.40 a secret per month, plus $0.05 per 10,000 API calls |
| dotenvx | Encrypted `.env` files in git | `dotenvx run -- npm run dev` | The process gets real values | Free; Armor from $5 a month |
| SOPS | Encrypted files in git | `sops exec-env secrets.enc.env 'npm run dev'` | No agent controls | Free |

Monthly prices are per month, billed yearly where the vendor bills that way.

## dotsafe: our pick

**Best for:** developers who want secrets out of the repo, off other people's servers, and away from AI coding agents.

dotsafe keeps secrets in a vault encrypted on your machine, with projects, environments that inherit from each other, and references between variables. It syncs through storage you already have: iCloud Drive, Google Drive, Dropbox, an S3 or R2 bucket, or WebDAV. There's no dotsafe server holding your vault, and every machine keeps an encrypted copy, so it works offline.

```bash
dotsafe import                    # ./.env into this project's development environment
dotsafe run -- npm run dev
```

Agents such as Claude Code, Cursor and Codex see variable names through its MCP server and ask to run commands. You approve each one, with Touch ID on a Mac, and values never reach the agent. Output comes back with secrets replaced by `[dotsafe:NAME]`, and OpenAI and Anthropic keys go through a local proxy, so the command never holds them. It also imports from Doppler, Infisical and 1Password, and rotates OpenAI, Cloudflare and AWS keys.

**Where it falls short:** one person per license, with no team sharing yet, and no Windows. If your team needs roles, SSO and change requests, Doppler or Infisical fits better. More in [what a local-first secret manager is](/blog/local-first-secret-manager).

## Doppler

**Best for:** teams that want one hosted source of truth, synced to CI and many hosting platforms.

Doppler keeps secrets in its cloud, organized by project and environment, and injects them with `doppler run`. Its syncs to CI and cloud platforms are its strength, and it has roles, change requests, SSO and activity logs on paid plans.

**Where it falls short:** your secrets live on Doppler's servers, paid plans are per user, and its MCP server, marked experimental, can read secret values, so only a scoped token limits what an agent sees. [dotsafe vs Doppler](/alternatives/doppler), or the full list of [Doppler alternatives](/blog/doppler-alternatives-2027).

## Infisical

**Best for:** teams that want Doppler's model, open source, with the option to self-host.

Infisical covers projects, environments, a CLI that injects secrets, access controls, SSO, SCIM, approvals and audit logs. It's MIT licensed apart from enterprise features, and you can use Infisical Cloud or run your own server. Agent Vault proxies credentials so agents can use them without holding them.

**Where it falls short:** someone runs a server that can decrypt your secrets, Infisical or you, and paid plans are per identity. [dotsafe vs Infisical](/alternatives/infisical).

## 1Password

**Best for:** people and teams who already pay for 1Password.

1Password keeps developer secrets next to your passwords, end to end encrypted. Your `.env` can hold `op://` references instead of values, and `op run` swaps in the real ones when your app starts. Its Environments MCP server lets agents see secret names but, by design, never values.

**Where it falls short:** a subscription and an account, closed source, and `op run` gives the process real values. [dotsafe vs 1Password](/alternatives/1password).

## Bitwarden Secrets Manager

**Best for:** teams that want end to end encryption at a lower per-user price.

Bitwarden Secrets Manager is end to end encrypted and open source, with projects, machine accounts that reach only the secrets you give them, and `bws run` for commands. Self-hosting is available on Enterprise.

**Where it falls short:** a process gets every value its machine account can reach, so scope each one tightly. [dotsafe vs Bitwarden](/alternatives/bitwarden-secrets-manager).

## HashiCorp Vault

**Best for:** companies that need secrets infrastructure: dynamic credentials, PKI, fine-grained policies.

Vault does far more than app secrets, and asks far more of you: a server, unsealing, storage and upgrades. It's under the Business Source License since 1.15; OpenBao is the MPL 2.0 fork, governed under the Linux Foundation.

**Where it falls short:** a lot to run for one developer's API keys. [dotsafe vs Vault](/alternatives/hashicorp-vault), or the full list of [HashiCorp Vault alternatives](/blog/hashicorp-vault-alternatives-2027).

## AWS Secrets Manager

**Best for:** teams on AWS whose secrets are mostly read by AWS workloads.

It's a managed service in your AWS account, priced per secret and per API call, with IAM deciding who reads what. There's nothing to run or upgrade.

**Where it falls short:** it ties you to AWS, and local development still needs a way to get secrets onto your machine.

## dotenvx

**Best for:** keeping a `.env` workflow, with the values encrypted and committed.

dotenvx encrypts each value in your `.env` in place and keeps the private key in `.env.keys`, or off your machine with its paid Armor service. It's free, runs on Windows too, and needs no account.

**Where it falls short:** whoever has the key can decrypt every value, including old ones in git history, and `dotenvx run` hands the process real values. [dotsafe vs dotenvx](/alternatives/dotenvx).

## SOPS

**Best for:** infrastructure teams that already use age, PGP or a cloud KMS.

SOPS encrypts the values in YAML, JSON and `.env` files so you can commit them, and leaves the keys readable so diffs stay sane. Access comes from age or PGP keys or a cloud KMS. It's free and MPL 2.0.

**Where it falls short:** variable names stay in cleartext, everything lives in git history, and there are no controls for AI agents. [dotsafe vs SOPS](/alternatives/sops).

## How to choose

- **You want secrets out of the repo and away from AI agents, with nothing to run:** dotsafe.
- **Your team needs one hosted source of truth synced everywhere:** Doppler, or Infisical if you might self-host.
- **You already pay for 1Password or Bitwarden:** their secrets features.
- **You need dynamic credentials and policies across a company:** HashiCorp Vault or OpenBao.
- **Your secrets are mostly used inside AWS:** AWS Secrets Manager.
- **You want encrypted files in git, for free:** dotenvx or SOPS.

More side-by-side posts: [best secret managers for AI coding agents](/blog/best-secret-managers-for-ai-coding-agents-2027) and [best .env file alternatives](/blog/best-env-file-alternatives-2027).

## Sources

Prices for Doppler, Infisical, 1Password, Bitwarden, AWS and dotenvx, and the Doppler, 1Password and Infisical agent docs, checked on December 16, 2026. OpenBao checked on December 13, 2026, and everything else between November 5 and 13, 2026. All from each vendor's own pages:

- Doppler: [pricing](https://www.doppler.com/pricing), [MCP server](https://docs.doppler.com/docs/mcp), [CLI](https://docs.doppler.com/docs/cli)
- Infisical: [pricing](https://infisical.com/pricing), [Agent Vault](https://infisical.com/docs/documentation/platform/agent-vault/overview), [license](https://github.com/Infisical/infisical/blob/main/LICENSE)
- 1Password: [personal pricing](https://1password.com/pricing/password-manager), [business pricing](https://1password.com/pricing/business), [secrets in environment variables](https://www.1password.dev/cli/secrets-environment-variables), [Environments MCP server](https://www.1password.dev/environments/mcp-server)
- Bitwarden: [Secrets Manager](https://bitwarden.com/products/secrets-manager/), [business pricing](https://bitwarden.com/pricing/business/), [CLI](https://bitwarden.com/help/secrets-manager-cli/)
- HashiCorp Vault: [license](https://github.com/hashicorp/vault/blob/main/LICENSE), [seal/unseal](https://developer.hashicorp.com/vault/docs/concepts/seal), [MCP server](https://developer.hashicorp.com/vault/docs/mcp-server/overview), [OpenBao](https://openbao.org)
- AWS Secrets Manager: [pricing](https://aws.amazon.com/secrets-manager/pricing/)
- dotenvx: [pricing](https://dotenvx.com/pricing), [quickstart](https://dotenvx.com/docs/quickstart)
- SOPS: [documentation](https://getsops.io/docs/), [passing secrets to other processes](https://getsops.io/docs/usage/advanced/)
- dotsafe: [quick start](/docs/quick-start), [agent docs](/docs/agents), [import and export](/docs/import-export)
