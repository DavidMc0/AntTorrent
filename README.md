# AntTorrent

A desktop BitTorrent client that can also publish torrents to the
[Autonomi](https://autonomi.com) network, so the files stay available after the
last seeder leaves.

![AntTorrent's dashboard, showing sample data](docs/images/dashboard.png)

> [!WARNING]
> **AntTorrent is in early development and has no release yet.** Publishing has
> been tested on a local test network, not on the live Autonomi network, and
> there is no way to download a publish from inside the app yet.

## How it works

AntTorrent is a normal torrent client first: qBittorrent does the downloading
and seeding behind the scenes. For any completed torrent, you can also choose
**Publish to Autonomi**:

1. The app works out the cost and shows it before you commit.
2. You confirm that you have the right to publish the content, and pay from your
   own wallet through WalletConnect. AntTorrent never sees your keys.
3. The files are stored on Autonomi with an `.ant` manifest that carries the
   torrent's infohash.

**Publishing is public and can't be undone.** Autonomi has no server, so nobody
can take a publish down. Only publish content you have the right to share.

## Status

| Feature | State |
|---|---|
| Torrent client on Windows | Working |
| Publishing to Autonomi | Working on a local test network; live network next |
| Downloading a publish, and share links | Planned next |
| Running an Autonomi node from the app | Planned |
| Finding publishes from people you follow | Planned |
| Linux and macOS | Planned, in that order |

[docs/PROGRESS.md](docs/PROGRESS.md) has the detail, and
[docs/SPECIFICATION.md](docs/SPECIFICATION.md) the full design.

## Building from source

Windows 10 or 11 only for now. You need [Node.js](https://nodejs.org) 22,
[Rust](https://rustup.rs) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

```powershell
git clone https://github.com/DavidMc0/AntTorrent.git
cd AntTorrent
npm ci
.\scripts\download-sidecar.ps1               # the Autonomi daemon
.\scripts\download-sidecar-qbittorrent.ps1   # qBittorrent
npx tauri dev
```

To look at the interface without any of that, run `npx vite -m demo` after
`npm ci`. It uses made-up torrents and publishes nothing.

Run the tests with `npm test`, and `cargo test --lib` in `src-tauri`.

[docs/screenshots/baseline](docs/screenshots/baseline/README.md) shows every main
screen, in light and dark. Each pull request captures them again; if yours changes
how the app looks, replace that folder with the `screenshots` artifact from its
Screenshots run. To capture them yourself, see `scripts/screenshots.mjs`.

## Credits and licence

AntTorrent is built on other people's work:

- [VueTorrent](https://github.com/VueTorrent/VueTorrent) (GPL-3.0): the
  interface is a fork of version 2.9.0, and its full history is kept here.
- [ant-ui](https://gitlab.com/autonomi/ant-ui), by Autonomi: the starting point
  for the desktop backend and payments. Its original interface is in `legacy/`.
- [qBittorrent](https://www.qbittorrent.org) and the Autonomi daemon run as
  separate programs and are downloaded by the scripts above.

AntTorrent is licensed under the [GNU GPL v3](LICENSE). It is an independent
project, not affiliated with or endorsed by Autonomi, qBittorrent or VueTorrent.
