# Third-party notices

AntTorrent is licensed under the GNU General Public License v3.0 (see
[LICENSE](LICENSE)). It builds on the work below, whose authors keep their
copyright. It is an independent project, not affiliated with or endorsed by any
of them.

AntTorrent's own source is at https://github.com/DavidMc0/AntTorrent, with the
history of the projects it was built from.

## Code in AntTorrent

### VueTorrent

- **Used for:** the interface. AntTorrent is a modified version of VueTorrent
  2.9.0, changed since 2026.
- **Authors:** Daan Wijns, Rémi Marseault and the VueTorrent contributors.
- **Licence:** GPL-3.0. The text is in [LICENSE](LICENSE).
- **Source:** https://github.com/VueTorrent/VueTorrent

### ant-ui

- **Used for:** the starting point of the desktop backend (`src-tauri/`), the
  wallet and payment code (`src/autonomi/`) and the sidecar download scripts,
  all modified since 2026. Its original interface is kept in `legacy/ant-ui/`
  for reference.
- **Authors:** Autonomi and the ant-ui contributors.
- **Licence:** GPL-3.0, as stated in the README of the version used
  (`legacy/ant-ui/README.md`). The text is in [LICENSE](LICENSE).
- **Source:** https://gitlab.com/autonomi/ant-ui

### Autonomi libraries

- **Used for:** storing, fetching and paying for files on the Autonomi network:
  `ant-core`, `ant-protocol`, `evmlib` and `self_encryption`, unmodified.
- **Copyright:** (c) 2026 The Autonomi Foundation S/A (`evmlib`,
  `self_encryption`); (c) 2024-2025 David Irvine (`ant-protocol`); Autonomi
  (`ant-core`).
- **Licence:** MIT or Apache-2.0. AntTorrent uses them under the MIT licence,
  below.
- **Source:** https://gitlab.com/autonomi and https://crates.io

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Programs shipped with AntTorrent

These run as separate programs and are not modified.

### qBittorrent

- **Used for:** all downloading and seeding.
- **Authors:** the qBittorrent project.
- **Licence:** GPL-2.0 or later.
- **Source:** https://github.com/qbittorrent/qBittorrent (the version is pinned
  in `scripts/download-sidecar-qbittorrent.ps1`)

### ant (the Autonomi daemon)

- **Used for:** managing Autonomi nodes.
- **Authors:** Autonomi and the ant-client contributors.
- **Licence:** MIT or Apache-2.0. The MIT text is above.
- **Source:** https://gitlab.com/autonomi/ant-client

## Other libraries

The other npm and Rust packages are listed in `package-lock.json` and
`src-tauri/Cargo.lock`. Each is under its own licence.
