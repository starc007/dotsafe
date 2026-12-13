# About dotsafe

> dotsafe is an open source, local-first secret manager for developers and their AI agents, made by one developer in Bengaluru, India.

## What it is

dotsafe keeps your `.env` files and API keys encrypted on your Mac and syncs them through storage you already own: iCloud Drive, Google Drive, Dropbox, an S3 or R2 bucket, or WebDAV. A desktop app and the `dotsafe` CLI share one vault. AI agents like Claude Code and Cursor can run commands with your keys after you approve them, without ever seeing a value.

## Why it exists

Most secret managers keep your secrets on their servers, or ask you to run one. For a developer's own API keys, that's a lot: an account, a service to trust, and a server that can read everything. dotsafe goes the other way. Your device holds the main copy, encrypted, and nothing we run can read it.

Coding agents made this more pressing. They need real keys to run tests and dev servers, and the easy way to give them keys is the `.env` file sitting in the repo, where every key ends up in their context. dotsafe lets them use keys without holding them. More on that in [Your AI coding agent shouldn't read your .env](/blog/ai-agents-and-env-files).

## Who makes it

dotsafe is built by Saurabh Chauhan, a design engineer in Bengaluru, India, who builds developer tools and the interfaces around them.

- [Website](https://saura3h.xyz)
- [GitHub](https://github.com/starc007)
- [X](https://x.com/saurra3h)
- [LinkedIn](https://www.linkedin.com/in/starc007)

## How it's run

- **Open source.** The app, the CLI and the vault format are on [GitHub](https://github.com/starc007/dotsafe) under the MIT license.
- **Paid once.** A one-time [license](/pricing) pays for the work. There's no free tier, no ads and no data to sell.
- **One server.** The only server we run handles licenses and checkout, and it never sees a vault. See the [privacy policy](/privacy) and [how the encryption works](/docs/security).

## Contact

Email [hi@dotsafe.dev](mailto:hi@dotsafe.dev), or [open an issue](https://github.com/starc007/dotsafe/issues) on GitHub.
