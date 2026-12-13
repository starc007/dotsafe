# What is a local-first secret manager?

> A local-first secret manager keeps your API keys and environment variables encrypted on your own device, works offline, and syncs without a vendor server that can read them. How that differs from hosted, self-hosted and zero-knowledge secret managers, and how to tell which one you're looking at.

A **local-first secret manager** keeps your secrets on your own device, encrypted, as the main copy. It works with no network, and when it syncs, it syncs through storage that only ever sees ciphertext. There's no vendor server that holds your secrets or can decrypt them.

That sounds close to "self-hosted" or "zero-knowledge", and the terms get mixed up. They answer different questions, and a tool can be one without the others.

## Four questions that sort secret managers

| Question | What it tells you |
| --- | --- |
| Where is the main copy? | On your device (local-first), or on a server you fetch from |
| Who runs the server? | The vendor (hosted), you (self-hosted), or nobody |
| Who can decrypt? | Only your devices (end to end, zero-knowledge), or the server too |
| Does it work offline? | Fully, from a cache, or not at all |

A local-first secret manager answers: your device, nobody, only your devices, fully.

## How the usual options compare

| Kind | Example | Main copy | Server can decrypt | Offline |
| --- | --- | --- | --- | --- |
| Hosted service | Doppler | Vendor's cloud | Yes | From a snapshot of recent secrets |
| Self-hosted platform | Infisical, HashiCorp Vault | Your server | Yes: the server decrypts to answer | Needs your server |
| Hosted, end to end encrypted | 1Password, Bitwarden Secrets Manager | Vendor's cloud | No | Depends on the client's cache |
| Encrypted files in git | dotenvx, SOPS | Your repo | No server | Yes |
| Local-first vault | dotsafe | Your device | No server | Yes |

**Self-hosted isn't the same as local-first.** Running Infisical or Vault yourself means you trust your own server instead of a vendor's, but that server still decrypts secrets to serve them, and you have to keep it running, patched and backed up.

**Zero-knowledge isn't the same as local-first.** 1Password and Bitwarden encrypt end to end, so they can't read your secrets, but the main copy lives in their cloud and you need their account.

**Encrypted files in git are local, with a different trade-off.** dotenvx and SOPS have no server at all. The secrets travel with your repo, and anyone with the key can decrypt every value in the file.

## Why developers pick local-first

- **Nothing to breach on someone else's side.** There's no vendor database of secrets, encrypted with keys the vendor holds.
- **It works on a plane.** Your secrets are on your machine, so `run` works with no network.
- **No account and no per-seat bill.** The storage is something you already pay for, or free.
- **Secrets stay out of the repo.** Unlike encrypted files in git, nothing secret is committed, so a leaked repo or a forked branch carries nothing.

## What it costs you

- **Team features are harder.** Roles, SSO and approval flows are what hosted services do well. Most local-first tools are built for one person or a small team.
- **Recovery is on you.** With no vendor holding a key, a forgotten password can't be reset. You need your recovery key.
- **Sync is only as good as the merge.** Two devices editing at once need a format that merges changes instead of overwriting them.

## How dotsafe does it

dotsafe is a local-first secret manager for developers and their AI agents:

- **The vault is a folder of encrypted files.** Names and values are encrypted with XChaCha20-Poly1305 under a vault key, which is sealed with a key derived from your master password by Argon2id, and with your recovery key.
- **You pick where it syncs:** iCloud Drive, Google Drive, Dropbox, an S3 or R2 bucket, or a WebDAV server. Whatever stores it sees only ciphertext, and changes made on two Macs at once are merged.
- **Every device keeps an encrypted copy,** so it works offline and syncs when it's back online.
- **No dotsafe server holds your vault.** The only server dotsafe runs checks licenses.
- **AI agents never get values.** They see names, ask to run a command, and you approve it. Output comes back with secrets replaced by `[dotsafe:NAME]`.

It's open source (MIT) and costs $49 once for up to 2 computers, Mac or Linux. Read [how the vault is encrypted](/docs/security), or compare it with [Doppler](/alternatives/doppler), [Infisical](/alternatives/infisical) and [1Password](/alternatives/1password).

## Sources

Checked on November 5, 2026 (SOPS on November 11, 2026):

- [Doppler security fact sheet](https://docs.doppler.com/docs/security-fact-sheet) and [fallback files](https://docs.doppler.com/docs/automatic-fallbacks)
- [Infisical security](https://infisical.com/docs/internals/security)
- [Vault seal/unseal](https://developer.hashicorp.com/vault/docs/concepts/seal)
- [1Password security](https://1password.com/security)
- [Bitwarden Secrets Manager overview](https://bitwarden.com/help/secrets-manager-overview/)
- [dotenvx](https://dotenvx.com) and [SOPS security model](https://getsops.io/docs/security/)
- dotsafe: [vault format](https://github.com/starc007/dotsafe/blob/main/docs/vault-format.md) and [threat model](https://github.com/starc007/dotsafe/blob/main/docs/architecture/threat-model.md)
