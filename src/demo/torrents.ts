/**
 * Fixed torrent data for the browser demo (`vite -m demo`), served by
 * `MockProvider`. Nothing here is random and nothing reads the real clock, so
 * the CI screenshots (`scripts/screenshots.mjs`) come out identical every run.
 *
 * Names are freely shareable content. Hashes and addresses are made up.
 */
import { FilePriority, PieceState, TorrentState, TrackerStatus } from '@/constants/qbit'
import type { Peer, Torrent, TorrentFile, TorrentProperties, Tracker } from '@/types/qbit/models'
import fixed from './fixed.json'

const MB = 1_000_000
const GB = 1_000_000_000
const MIB = 1024 * 1024
const HOUR = 3600
const DAY = 24 * HOUR

/** qBittorrent's "no estimate" value. */
const ETA_INFINITE = 8_640_000

/** The moment the demo data describes (Unix seconds). The screenshot harness sets the page's clock to it. */
export const DEMO_NOW = Date.parse(fixed.now) / 1000

export const DEMO_CATEGORIES = ['Films', 'Linux', 'Audiobooks', 'Datasets']
export const DEMO_TAGS = ['4K', 'Creative Commons', 'Keep seeding']

export const DEMO_HASHES = fixed.hashes

interface DemoSpec {
  hash: string
  name: string
  state: TorrentState
  /** `[path, bytes]`, in torrent order. Empty while a magnet has no metadata. */
  files: [string, number][]
  /** Fraction downloaded. */
  done: number
  addedAgo: number
  /** Seconds the download took, for finished torrents. */
  took?: number
  dlspeed?: number
  upspeed?: number
  ratio?: number
  /** `[connected, in the swarm]` */
  seeds: [number, number]
  leeches: [number, number]
  category: string
  tags?: string[]
  tracker: string
  comment?: string
  priority?: number
}

const OPEN_TRACKER = 'udp://tracker.opentrackr.org:1337/announce'

// The Autonomi states in `./autonomi.ts` belong to the first five, so the
// interesting badges are near the top of the list.
const SPECS: DemoSpec[] = [
  {
    hash: DEMO_HASHES.sintel,
    name: 'Sintel (2010) 4K',
    state: TorrentState.UPLOADING,
    files: [
      ['Sintel (2010) 4K/Sintel.2010.2160p.mkv', 5_872 * MB],
      ['Sintel (2010) 4K/Extras/Making of Sintel.mp4', 311 * MB],
      ['Sintel (2010) 4K/Subtitles/Sintel.en.srt', 7_412],
      ['Sintel (2010) 4K/Subtitles/Sintel.es.srt', 7_803],
      ['Sintel (2010) 4K/Subtitles/Sintel.nl.srt', 7_655],
      ['Sintel (2010) 4K/poster.jpg', 1_284_110],
      ['Sintel (2010) 4K/LICENSE.txt', 1_066]
    ],
    done: 1,
    addedAgo: 26 * DAY,
    took: 47 * 60,
    upspeed: 1_840_000,
    ratio: 3.27,
    seeds: [0, 41],
    leeches: [6, 18],
    category: 'Films',
    tags: ['4K', 'Creative Commons'],
    tracker: OPEN_TRACKER,
    comment: 'Blender Foundation open movie, CC BY 3.0. https://durian.blender.org'
  },
  {
    hash: DEMO_HASHES.bigBuckBunny,
    name: 'Big Buck Bunny (2008) 1080p',
    state: TorrentState.STALLED_UP,
    files: [
      ['Big Buck Bunny (2008) 1080p/big_buck_bunny_1080p.mp4', 725 * MB],
      ['Big Buck Bunny (2008) 1080p/poster.jpg', 842_310]
    ],
    done: 1,
    addedAgo: 19 * DAY,
    took: 12 * 60,
    ratio: 1.84,
    seeds: [0, 63],
    leeches: [0, 4],
    category: 'Films',
    tags: ['Creative Commons'],
    tracker: OPEN_TRACKER,
    comment: 'Blender Foundation open movie, CC BY 3.0. https://peach.blender.org'
  },
  {
    hash: DEMO_HASHES.tearsOfSteel,
    name: 'Tears of Steel (2012) 4K',
    state: TorrentState.UPLOADING,
    files: [
      ['Tears of Steel (2012) 4K/tears_of_steel_2160p.mkv', 6_674 * MB],
      ['Tears of Steel (2012) 4K/tears_of_steel.en.srt', 5_120]
    ],
    done: 1,
    addedAgo: 14 * DAY,
    took: 65 * 60,
    upspeed: 412_000,
    ratio: 0.92,
    seeds: [0, 22],
    leeches: [2, 9],
    category: 'Films',
    tags: ['4K', 'Creative Commons'],
    tracker: OPEN_TRACKER,
    comment: 'Blender Foundation open movie, CC BY 3.0. https://mango.blender.org'
  },
  {
    hash: DEMO_HASHES.cosmosLaundromat,
    name: 'Cosmos Laundromat (2015) 2K',
    state: TorrentState.PAUSED_UP,
    files: [['Cosmos Laundromat (2015) 2K.mp4', 1_214 * MB]],
    done: 1,
    addedAgo: 11 * DAY,
    took: 21 * 60,
    ratio: 2.05,
    seeds: [0, 12],
    leeches: [0, 1],
    category: 'Films',
    tags: ['Creative Commons'],
    tracker: OPEN_TRACKER,
    comment: 'Blender Institute open movie, CC BY 4.0. https://gooseberry.blender.org'
  },
  {
    hash: DEMO_HASHES.sherlockHolmes,
    name: 'The Adventures of Sherlock Holmes (LibriVox)',
    state: TorrentState.STALLED_UP,
    files: [
      'A Scandal in Bohemia',
      'The Red-Headed League',
      'A Case of Identity',
      'The Boscombe Valley Mystery',
      'The Five Orange Pips',
      'The Man with the Twisted Lip',
      'The Blue Carbuncle',
      'The Speckled Band',
      "The Engineer's Thumb",
      'The Noble Bachelor',
      'The Beryl Coronet',
      'The Copper Beeches'
    ].map((title, i) => [`The Adventures of Sherlock Holmes (LibriVox)/${String(i + 1).padStart(2, '0')} - ${title}.mp3`, 26_400_000 + i * 417_000]),
    done: 1,
    addedAgo: 9 * DAY,
    took: 6 * 60,
    ratio: 0.41,
    seeds: [0, 7],
    leeches: [0, 0],
    category: 'Audiobooks',
    tracker: OPEN_TRACKER,
    comment: 'Public domain recording. https://librivox.org'
  },
  {
    hash: DEMO_HASHES.ubuntu,
    name: 'ubuntu-24.04.3-desktop-amd64.iso',
    state: TorrentState.UPLOADING,
    files: [['ubuntu-24.04.3-desktop-amd64.iso', 6_345_887_744]],
    done: 1,
    addedAgo: 6 * DAY,
    took: 18 * 60,
    upspeed: 3_260_000,
    ratio: 5.63,
    seeds: [0, 2_418],
    leeches: [11, 87],
    category: 'Linux',
    tags: ['Keep seeding'],
    tracker: 'https://torrent.ubuntu.com/announce',
    comment: 'Ubuntu CD releases.ubuntu.com'
  },
  {
    hash: DEMO_HASHES.debian,
    name: 'debian-13.2.0-amd64-DVD-1.iso',
    state: TorrentState.DOWNLOADING,
    files: [['debian-13.2.0-amd64-DVD-1.iso', 3_992_977_408]],
    done: 0.624,
    addedAgo: 14 * 60,
    dlspeed: 8_420_000,
    upspeed: 655_000,
    ratio: 0.08,
    seeds: [38, 912],
    leeches: [7, 54],
    category: 'Linux',
    tracker: 'http://bttracker.debian.org:6969/announce',
    comment: 'Debian CD from cdimage.debian.org',
    priority: 1
  },
  {
    hash: DEMO_HASHES.wikipedia,
    name: 'enwiki-20261201-pages-articles-multistream.xml.bz2',
    state: TorrentState.STALLED_DL,
    files: [['enwiki-20261201-pages-articles-multistream.xml.bz2', 25_310_442_118]],
    done: 0.973,
    addedAgo: 5 * DAY,
    ratio: 0.31,
    seeds: [0, 0],
    leeches: [3, 11],
    category: 'Datasets',
    tracker: OPEN_TRACKER,
    comment: 'Wikipedia database dump, CC BY-SA 4.0. https://dumps.wikimedia.org',
    priority: 2
  },
  {
    hash: DEMO_HASHES.fedora,
    name: 'Fedora-Workstation-Live-43-x86_64',
    state: TorrentState.FORCED_DL,
    files: [
      ['Fedora-Workstation-Live-43-x86_64/Fedora-Workstation-Live-43-1.6.x86_64.iso', 2_742_190_080],
      ['Fedora-Workstation-Live-43-x86_64/Fedora-Workstation-43-1.6-x86_64-CHECKSUM', 1_020]
    ],
    done: 0.187,
    addedAgo: 3 * 60,
    dlspeed: 3_150_000,
    upspeed: 48_000,
    ratio: 0.01,
    seeds: [21, 304],
    leeches: [4, 19],
    category: 'Linux',
    tracker: 'http://torrent.fedoraproject.org:6969/announce',
    comment: 'https://fedoraproject.org',
    priority: 3
  },
  {
    hash: DEMO_HASHES.arch,
    name: 'archlinux-2026.12.01-x86_64.iso',
    state: TorrentState.QUEUED_DL,
    files: [['archlinux-2026.12.01-x86_64.iso', 1_489_502_208]],
    done: 0,
    addedAgo: 2 * 60,
    seeds: [0, 688],
    leeches: [0, 12],
    category: 'Linux',
    tracker: 'http://tracker.archlinux.org:6969/announce',
    priority: 4
  },
  {
    hash: DEMO_HASHES.openStreetMap,
    name: 'planet-261221.osm.pbf',
    state: TorrentState.PAUSED_DL,
    files: [['planet-261221.osm.pbf', 86_204_118_334]],
    done: 0.348,
    addedAgo: 7 * DAY,
    ratio: 0.12,
    seeds: [0, 57],
    leeches: [0, 8],
    category: 'Datasets',
    tracker: OPEN_TRACKER,
    comment: 'OpenStreetMap contributors, ODbL 1.0. https://planet.openstreetmap.org',
    priority: 5
  },
  {
    hash: DEMO_HASHES.gutenberg,
    name: 'Project Gutenberg - Top 100 EPUBs',
    state: TorrentState.MISSING_FILES,
    files: [
      ['Project Gutenberg - Top 100 EPUBs/Frankenstein.epub', 471_224],
      ['Project Gutenberg - Top 100 EPUBs/Moby Dick.epub', 816_301],
      ['Project Gutenberg - Top 100 EPUBs/Pride and Prejudice.epub', 24_802_117]
    ],
    done: 1,
    addedAgo: 88 * DAY,
    took: 60,
    ratio: 12.4,
    seeds: [0, 0],
    leeches: [0, 0],
    category: '',
    tracker: '',
    comment: 'Public domain books. https://www.gutenberg.org'
  },
  {
    hash: DEMO_HASHES.apollo,
    name: 'Apollo 11 Flight Journal and Photography',
    state: TorrentState.CHECKING_DL,
    files: [
      ['Apollo 11 Flight Journal and Photography/Flight Journal.pdf', 96 * MB],
      ['Apollo 11 Flight Journal and Photography/Magazine 40-S.zip', 3.4 * GB]
    ],
    done: 0.551,
    addedAgo: 2 * DAY,
    ratio: 0.05,
    seeds: [0, 5],
    leeches: [0, 2],
    category: '',
    tracker: OPEN_TRACKER,
    comment: 'NASA, public domain',
    priority: 6
  },
  {
    hash: DEMO_HASHES.spring,
    name: 'Spring (2019) 4K',
    state: TorrentState.META_DL,
    files: [],
    done: 0,
    addedAgo: 20,
    seeds: [0, 0],
    leeches: [1, 1],
    category: 'Films',
    tracker: OPEN_TRACKER,
    priority: 7
  }
]

const sizeOf = (spec: DemoSpec) => spec.files.reduce((total, [, size]) => total + size, 0)

/** 256 KiB to 32 MiB, doubling until the torrent has no more than 2,000 pieces or so. */
function pieceSizeOf(spec: DemoSpec): number {
  let size = MIB / 4
  while (size < 32 * MIB && sizeOf(spec) / size > 2_000) size *= 2
  return size
}

function toTorrent(spec: DemoSpec): Torrent {
  const size = sizeOf(spec)
  const completed = Math.round(size * spec.done)
  const uploaded = Math.round(completed * (spec.ratio ?? 0))
  const added_on = DEMO_NOW - spec.addedAgo
  const completion_on = spec.took === undefined ? -1 : added_on + spec.took
  const dlspeed = spec.dlspeed ?? 0
  const save_path = spec.category ? `/downloads/${spec.category.toLowerCase()}` : '/downloads'
  const isActive = dlspeed > 0 || (spec.upspeed ?? 0) > 0

  return {
    added_on,
    amount_left: size - completed,
    auto_tmm: true,
    availability: dlspeed > 0 ? spec.seeds[0] + spec.done : spec.state === TorrentState.STALLED_DL ? 0.984 : -1,
    category: spec.category,
    completed,
    completion_on,
    content_path: `${save_path}/${spec.name}`,
    dl_limit: 0,
    dlspeed,
    download_path: '',
    downloaded: completed,
    downloaded_session: completed,
    eta: dlspeed > 0 ? Math.floor((size - completed) / dlspeed) : ETA_INFINITE,
    f_l_piece_prio: false,
    force_start: spec.state === TorrentState.FORCED_DL,
    hash: spec.hash,
    inactive_seeding_time_limit: -2,
    infohash_v1: spec.hash,
    infohash_v2: '',
    last_activity: isActive ? DEMO_NOW : DEMO_NOW - 5 * HOUR,
    magnet_uri: `magnet:?xt=urn:btih:${spec.hash}&dn=${encodeURIComponent(spec.name)}`,
    max_inactive_seeding_time: -1,
    max_ratio: -1,
    max_seeding_time: -1,
    name: spec.name,
    num_complete: spec.seeds[1],
    num_incomplete: spec.leeches[1],
    num_leechs: spec.leeches[0],
    num_seeds: spec.seeds[0],
    priority: spec.priority ?? 0,
    progress: spec.done === 1 ? 1 : size ? completed / size : 0,
    ratio: spec.ratio ?? 0,
    ratio_limit: -2,
    save_path,
    seeding_time: spec.took === undefined ? 0 : spec.addedAgo - spec.took,
    seeding_time_limit: -2,
    seen_complete: spec.seeds[1] > 0 ? DEMO_NOW - 60 : -1,
    seq_dl: false,
    size,
    state: spec.state,
    super_seeding: false,
    tags: (spec.tags ?? []).join(', '),
    time_active: spec.addedAgo,
    total_size: size,
    tracker: spec.tracker,
    trackers_count: spec.tracker ? 1 : 0,
    up_limit: 0,
    uploaded,
    uploaded_session: Math.round(uploaded / 4),
    upspeed: spec.upspeed ?? 0
  }
}

const TORRENTS = SPECS.map(toTorrent)

export function demoTorrents(): Torrent[] {
  return TORRENTS.map(torrent => ({ ...torrent }))
}

/** Falls back to the first torrent, so a stale link still shows something. */
function specOf(hash: string): DemoSpec {
  return SPECS.find(spec => spec.hash === hash) ?? SPECS[0]
}

/** Mostly downloaded in order, then scattered, with a few pieces in flight. */
export function demoPieceStates(hash: string): PieceState[] {
  const spec = specOf(hash)
  const count = Math.ceil(sizeOf(spec) / pieceSizeOf(spec))
  if (spec.done === 1) return new Array(count).fill(PieceState.DOWNLOADED)

  const inOrder = spec.done * 0.7
  const scattered = (spec.done - inOrder) / (1 - inOrder)
  return Array.from({ length: count }, (_, i) => {
    if (i / count < inOrder) return PieceState.DOWNLOADED
    // Blocks of 8 pieces, picked by a fixed multiplicative hash.
    const pick = ((Math.floor(i / 8) * 7_919) % 1_000) / 1_000
    if (pick < scattered) return PieceState.DOWNLOADED
    return spec.dlspeed && pick < scattered + 0.05 ? PieceState.DOWNLOADING : PieceState.MISSING
  })
}

export function demoFiles(hash: string, indexes?: number[]): TorrentFile[] {
  const spec = specOf(hash)
  const pieceSize = pieceSizeOf(spec)
  const { progress } = toTorrent(spec)
  let offset = 0

  const files = spec.files.map(([name, size], index): TorrentFile => {
    const first = Math.floor(offset / pieceSize)
    offset += size
    return {
      availability: 1,
      index,
      is_seed: index === 0 ? progress === 1 : undefined,
      name,
      piece_range: [first, Math.floor((offset - 1) / pieceSize)],
      priority: FilePriority.NORMAL,
      progress,
      size
    }
  })
  return indexes ? files.filter(file => indexes.includes(file.index)) : files
}

export function demoProperties(hash: string): TorrentProperties {
  const spec = specOf(hash)
  const torrent = toTorrent(spec)
  const pieces = demoPieceStates(hash)
  const downloadTime = spec.took ?? spec.addedAgo

  return {
    addition_date: torrent.added_on,
    comment: spec.comment ?? '',
    completion_date: torrent.completion_on,
    created_by: 'libtorrent',
    creation_date: torrent.added_on - 30 * DAY,
    dl_limit: -1,
    dl_speed: torrent.dlspeed,
    dl_speed_avg: Math.round(torrent.downloaded / downloadTime),
    download_path: torrent.download_path,
    eta: torrent.eta,
    hash: torrent.hash,
    infohash_v1: torrent.infohash_v1,
    infohash_v2: torrent.infohash_v2,
    is_private: false,
    last_seen: torrent.seen_complete,
    name: torrent.name,
    nb_connections: torrent.num_seeds + torrent.num_leechs,
    nb_connections_limit: 100,
    peers: torrent.num_leechs,
    peers_total: torrent.num_incomplete,
    piece_size: pieceSizeOf(spec),
    pieces_have: pieces.filter(state => state === PieceState.DOWNLOADED).length,
    pieces_num: pieces.length,
    reannounce: 1_260,
    save_path: torrent.save_path,
    seeding_time: torrent.seeding_time,
    seeds: torrent.num_seeds,
    seeds_total: torrent.num_complete,
    share_ratio: torrent.ratio,
    time_elapsed: torrent.time_active,
    total_downloaded: torrent.downloaded,
    total_downloaded_session: torrent.downloaded_session,
    total_size: torrent.total_size,
    total_uploaded: torrent.uploaded,
    total_uploaded_session: torrent.uploaded_session,
    total_wasted: 0,
    up_limit: -1,
    up_speed: torrent.upspeed,
    up_speed_avg: Math.round(torrent.uploaded / torrent.time_active)
  }
}

export function demoTrackers(hash: string): Tracker[] {
  const torrent = toTorrent(specOf(hash))
  const builtIn = (name: string, peers: number): Tracker => ({
    msg: '',
    num_downloaded: 0,
    num_leeches: 0,
    num_peers: peers,
    num_seeds: 0,
    status: TrackerStatus.WORKING,
    tier: -1,
    url: `** [${name}] **`
  })

  const trackers = [builtIn('DHT', torrent.num_leechs), builtIn('PeX', 0), builtIn('LSD', 0)]
  if (torrent.tracker) {
    trackers.push(
      {
        msg: '',
        num_downloaded: torrent.num_complete * 9,
        num_leeches: torrent.num_incomplete,
        num_peers: torrent.num_seeds + torrent.num_leechs,
        num_seeds: torrent.num_complete,
        status: TrackerStatus.WORKING,
        tier: 0,
        url: torrent.tracker
      },
      {
        msg: 'Connection timed out',
        num_downloaded: -1,
        num_leeches: -1,
        num_peers: -1,
        num_seeds: -1,
        status: TrackerStatus.NOT_WORKING,
        tier: 1,
        url: 'udp://tracker.example.org:6969/announce'
      }
    )
  }
  return trackers
}

// Addresses from the ranges reserved for documentation (RFC 5737).
const PEERS: [ip: string, port: number, client: string, id: string, connection: string, country: string, code: string][] = [
  ['192.0.2.14', 51413, 'Transmission 4.0.6', '-TR4060-', 'BT', 'Germany', 'de'],
  ['198.51.100.27', 6881, 'qBittorrent v5.2.2', '-qB5220-', 'μTP', 'Netherlands', 'nl'],
  ['203.0.113.81', 16881, 'Deluge/2.1.1 libtorrent/2.0.5.0', '-DE211s-', 'BT', 'Canada', 'ca'],
  ['192.0.2.203', 40122, 'qBittorrent v5.1.0', '-qB5100-', 'μTP', 'Japan', 'jp'],
  ['198.51.100.96', 28915, 'libtorrent (Rakshasa) 0.15.1', '-lt0F01-', 'BT', 'France', 'fr'],
  ['203.0.113.150', 55012, 'BiglyBT 3.8.0.0', '-BI3800-', 'μTP', 'Brazil', 'br']
]

/** Up to six connected peers, sharing out the torrent's transfer speeds. */
export function demoPeers(hash: string): Record<string, Peer> {
  const torrent = toTorrent(specOf(hash))
  const count = Math.min(PEERS.length, torrent.num_seeds + torrent.num_leechs)
  const shares = (count * (count + 1)) / 2

  return Object.fromEntries(
    PEERS.slice(0, count).map(([ip, port, client, peer_id_client, connection, country, country_code], i) => {
      const share = (count - i) / shares
      const isSeed = i < torrent.num_seeds
      const peer: Peer = {
        client,
        connection,
        country,
        country_code,
        dl_speed: isSeed ? Math.round(torrent.dlspeed * share) : 0,
        downloaded: isSeed ? Math.round(torrent.downloaded * share * 0.8) : 0,
        files: torrent.name,
        flags: isSeed ? 'D X P' : 'U H P',
        flags_desc: isSeed ? 'D = Interested (local) and unchoked (peer)\nX = Peer from PEX\nP = μTP' : 'U = Interested (peer) and unchoked (local)\nH = Peer from DHT\nP = μTP',
        ip,
        peer_id_client,
        port,
        progress: isSeed ? 1 : 0.12 + i * 0.13,
        relevance: isSeed ? 1 - torrent.progress : 0,
        up_speed: isSeed ? 0 : Math.round(torrent.upspeed * share),
        uploaded: isSeed ? 0 : Math.round(torrent.uploaded * share * 0.1)
      }
      return [`${ip}:${port}`, peer]
    })
  )
}
