import { TorrentState } from '@/constants/qbit'

/** What the interface calls a torrent's state. Labels: `autonomi.status` in `autonomi.en.json`. */
export enum TorrentStatus {
  DOWNLOADING = 'downloading',
  WAITING = 'waiting',
  SEEDING = 'seeding',
  PAUSED = 'paused',
  QUEUED = 'queued',
  CHECKING = 'checking',
  ATTENTION = 'attention'
}

export const torrentStatuses: Record<TorrentState, TorrentStatus> = {
  [TorrentState.META_DL]: TorrentStatus.DOWNLOADING,
  [TorrentState.FORCED_META_DL]: TorrentStatus.DOWNLOADING,
  [TorrentState.FORCED_DL]: TorrentStatus.DOWNLOADING,
  [TorrentState.DOWNLOADING]: TorrentStatus.DOWNLOADING,
  [TorrentState.ALLOCATING]: TorrentStatus.DOWNLOADING,
  [TorrentState.STALLED_DL]: TorrentStatus.WAITING,
  [TorrentState.FORCED_UP]: TorrentStatus.SEEDING,
  [TorrentState.UPLOADING]: TorrentStatus.SEEDING,
  [TorrentState.STALLED_UP]: TorrentStatus.SEEDING,
  [TorrentState.PAUSED_DL]: TorrentStatus.PAUSED,
  [TorrentState.PAUSED_UP]: TorrentStatus.PAUSED,
  [TorrentState.QUEUED_DL]: TorrentStatus.QUEUED,
  [TorrentState.QUEUED_UP]: TorrentStatus.QUEUED,
  [TorrentState.CHECKING_DL]: TorrentStatus.CHECKING,
  [TorrentState.CHECKING_UP]: TorrentStatus.CHECKING,
  [TorrentState.CHECKING_RESUME_DATA]: TorrentStatus.CHECKING,
  [TorrentState.MOVING]: TorrentStatus.CHECKING,
  [TorrentState.MISSING_FILES]: TorrentStatus.ATTENTION,
  [TorrentState.ERROR]: TorrentStatus.ATTENTION,
  [TorrentState.UNKNOWN]: TorrentStatus.ATTENTION
}

/** Every qBittorrent state that shows as `status`. */
export function torrentStatesOf(status: TorrentStatus): TorrentState[] {
  return Object.values(TorrentState).filter(state => torrentStatuses[state] === status)
}

/** Torrents doing something right now, for the sidebar's "Active" filter. */
export const activeTorrentStates: readonly TorrentState[] = [
  TorrentState.UPLOADING,
  TorrentState.CHECKING_UP,
  TorrentState.FORCED_UP,
  TorrentState.ALLOCATING,
  TorrentState.DOWNLOADING,
  TorrentState.META_DL,
  TorrentState.FORCED_META_DL,
  TorrentState.CHECKING_DL,
  TorrentState.FORCED_DL,
  TorrentState.CHECKING_RESUME_DATA,
  TorrentState.MOVING
]

/**
 * qBittorrent 5 renamed `pausedDL` / `pausedUP` to `stoppedDL` / `stoppedUP`.
 * The colours, filters and translations all use the old names.
 */
export function normaliseTorrentState(state: string): TorrentState {
  if (state === 'stoppedDL') return TorrentState.PAUSED_DL
  if (state === 'stoppedUP') return TorrentState.PAUSED_UP
  return Object.values(TorrentState).includes(state as TorrentState) ? (state as TorrentState) : TorrentState.UNKNOWN
}
