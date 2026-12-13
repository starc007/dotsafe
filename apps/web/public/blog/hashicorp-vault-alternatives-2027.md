# Best HashiCorp Vault alternatives in 2027

> Eight HashiCorp Vault alternatives compared: dotsafe, OpenBao, Infisical, AWS Secrets Manager, Doppler, 1Password, Bitwarden Secrets Manager and SOPS. Our pick is dotsafe, for developers whose Vault mostly holds their own app secrets. License, what you have to run, price, and which one fits once you know why you're leaving Vault.

HashiCorp Vault can do almost anything with secrets: dynamic database credentials, PKI, encryption as a service, fine-grained policies. It also asks a lot: a server to run, unsealing, storage, upgrades, and since version 1.15, the Business Source License instead of an open source one.

> [!TIP]
> **Our pick: dotsafe.** If your Vault mostly holds API keys and database URLs for your own apps, you don't need a secrets server. dotsafe keeps them encrypted on your Mac, synced through storage you already own, with nothing to run, unseal or upgrade. AI coding agents never get a value, it's open source (MIT), and it's $49 once. If you need dynamic credentials, PKI or policies across a company, OpenBao is the straight swap.

Most people looking for a Vault alternative want one of three things: **something much simpler** for their own app secrets, **the same thing under an open source license**, or **the same job without running a server**. This post sorts the alternatives that way.

We make dotsafe, one of the tools below, so read this knowing that. Each section says who a tool suits, and every claim about another product links to its own pages, checked on the dates at the bottom.

## At a glance

| | Kind | You run a server | License | Price |
| --- | --- | --- | --- | --- |
| **dotsafe (our pick)** | Local encrypted vault | No | MIT | $49 once, 2 computers |
| HashiCorp Vault | Secrets infrastructure | Yes, or pay for HCP Vault Dedicated | Business Source License 1.1 | Community edition free to self-host |
| OpenBao | Vault fork | Yes | MPL 2.0 | Free |
| Infisical | Secrets platform | Optional: cloud or self-hosted | MIT, enterprise features separate | Free for 5 identities; Pro $20 an identity |
| AWS Secrets Manager | Cloud service | No (AWS runs it) | Proprietary | $0.40 a secret per month, plus $0.05 per 10,000 API calls |
| Doppler | Hosted service | No | Service closed; CLI Apache-2.0 | Free for 3 users, then $8 a user |
| 1Password | Hosted, end to end encrypted | No | Proprietary | From $3.99 a month; Business $8.99 a user |
| Bitwarden Secrets Manager | Hosted, end to end encrypted | No, or self-host on Enterprise | Server AGPL 3.0 | Free for 2 users; Teams $6 a user |
| SOPS | Encrypted files in git | No | MPL 2.0 | Free |

Monthly prices are per month, billed yearly where the vendor bills that way.

## Something much simpler

If Vault was really holding your own app's API keys and database URLs, you may not need a secrets server at all.

### dotsafe: our pick

**Best for:** developers who used Vault for their own app secrets and want them encrypted on their own machine, with AI coding agents kept away from the values.

dotsafe keeps secrets in a vault encrypted on your Mac, synced through storage you already own: iCloud Drive, Google Drive, Dropbox, an S3 or R2 bucket, or WebDAV. There's no server to run or unseal, and no dotsafe server holding your vault. `dotsafe run -- npm run dev` replaces `vault kv get` and Vault Agent for local work, and a [daemon](/docs/servers) runs cron jobs on a Linux server with no password or token stored on its disk.

Agents such as Claude Code, Cursor and Codex see variable names only and ask to run commands, which you approve, with Touch ID on a Mac. Values never reach them.

**Where it falls short:** it's not infrastructure. No dynamic credentials, PKI or fine-grained policies, and one person per license with no team sharing yet. If you need those, OpenBao is the straight swap. [dotsafe vs Vault](/alternatives/hashicorp-vault).

### SOPS

**Best for:** infrastructure teams that keep config in git and already use age, PGP or a cloud KMS.

SOPS encrypts the values in YAML, JSON and `.env` files so you can commit them. It can even use Vault's transit engine as its key. Key names stay in cleartext. [dotsafe vs SOPS](/alternatives/sops).

## The same thing, open source

### OpenBao

**Best for:** teams that run Vault today and want to stay on it, under an open source license.

OpenBao is a community fork of Vault, managed by the Linux Foundation's OpenSSF and licensed MPL 2.0, the license Vault had before 1.15. It's the closest thing to a drop-in replacement: same model, same concepts, same operational work.

**Where it falls short:** you still run, unseal, store and upgrade a Vault-style server. It fixes the license, not the workload.

## The same job, without running Vault

### Infisical

**Best for:** teams that want a secrets platform with a friendlier developer workflow, hosted or self-hosted.

Infisical covers projects, environments, a CLI that injects secrets, access controls, SSO, SCIM, approvals and audit logs. Use Infisical Cloud and there's nothing to run, or host it yourself. Either way the server decrypts secrets to answer requests, as Vault's does once unsealed. [dotsafe vs Infisical](/alternatives/infisical).

### AWS Secrets Manager

**Best for:** teams already on AWS whose secrets are mostly used by AWS workloads.

It's a managed service inside your AWS account, priced per secret and per API call. There's nothing to unseal or upgrade.

**Where it falls short:** it ties you to AWS, and local development still needs a way to get secrets onto your machine.

### Doppler

**Best for:** teams that want hosted secrets synced to many platforms, with little setup.

Doppler keeps secrets in its cloud, syncs them to CI and cloud platforms, and runs your app with `doppler run`. It has roles, change requests, SSO and activity logs. [dotsafe vs Doppler](/alternatives/doppler), or the full list of [Doppler alternatives](/blog/doppler-alternatives-2027).

### 1Password and Bitwarden Secrets Manager

**Best for:** teams that want end to end encryption, so the vendor can't read their secrets.

Both encrypt end to end. 1Password keeps developer secrets next to your passwords and runs commands with `op run`. Bitwarden Secrets Manager has machine accounts scoped to the secrets you give them, and `bws run`. [dotsafe vs 1Password](/alternatives/1password), [dotsafe vs Bitwarden](/alternatives/bitwarden-secrets-manager).

## How to choose

- **You only need your own app secrets, safely:** dotsafe for a local vault, or SOPS for files in git.
- **You like Vault, not its license:** OpenBao.
- **You want Vault's job done without running it:** Infisical, AWS Secrets Manager or Doppler.
- **You want end to end encryption from a hosted service:** 1Password or Bitwarden Secrets Manager.

## Sources

AWS Secrets Manager and OpenBao checked on December 13, 2026; the rest on November 5, 2026 (SOPS on November 11, 2026), from each vendor's own pages:

- HashiCorp Vault: [license](https://github.com/hashicorp/vault/blob/main/LICENSE), [HCP Vault Dedicated tiers](https://developer.hashicorp.com/hcp/docs/vault/tiers-and-features), [seal/unseal](https://developer.hashicorp.com/vault/docs/concepts/seal), [Vault Agent process supervisor](https://developer.hashicorp.com/vault/docs/agent-and-proxy/agent/process-supervisor)
- OpenBao: [openbao.org](https://openbao.org) and [license](https://github.com/openbao/openbao/blob/main/LICENSE)
- AWS Secrets Manager: [pricing](https://aws.amazon.com/secrets-manager/pricing/)
- Infisical: [pricing](https://infisical.com/pricing), [security](https://infisical.com/docs/internals/security), [license](https://github.com/Infisical/infisical/blob/main/LICENSE)
- Doppler: [pricing](https://www.doppler.com/pricing), [security fact sheet](https://docs.doppler.com/docs/security-fact-sheet)
- 1Password: [business pricing](https://1password.com/pricing/business), [personal pricing](https://1password.com/pricing/password-manager), [security](https://1password.com/security)
- Bitwarden: [Secrets Manager](https://bitwarden.com/products/secrets-manager/), [business pricing](https://bitwarden.com/pricing/business/), [license FAQ](https://github.com/bitwarden/server/blob/main/LICENSE_FAQ.md)
- SOPS: [documentation](https://getsops.io/docs/), [key management](https://getsops.io/docs/usage/key-management/)
