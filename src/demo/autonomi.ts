/**
 * Puts the demo's finished torrents into fixed Autonomi states, so every badge
 * and detail tab can be seen (and captured) without a network or a wallet.
 * Loaded by `main.ts` in demo mode only.
 *
 * Every state is reached through the store's own code, so the demo cannot show
 * something the app can't. Two of the states a user would name have no display
 * of their own in the app today:
 *  - *Preparing* is only shown inside the Publish dialog, while it quotes.
 *  - *Failed* and *interrupted* share one status, `interrupted`. Both are
 *    seeded, each by its own route.
 * The app does not track a publish's percentage either, so *publishing* is
 * seeded without one.
 */
import { PublishQuote, PublishStalledError } from '@/autonomi/autonomiService'
import { useAutonomiStore } from '@/stores/useAutonomiStore'
import { DEMO_HASHES, DEMO_NOW } from './torrents'

const PUBLISHED_ADDRESS = 'db6b7948dd35e1f0bbcdfdeaef829c75f229b5a399be0bc16a7c6db61c534a7f'

/**
 * A quote whose publish ends in `error`. `completePublish` reads `raw` before
 * anything else, so throwing there needs no demo-only path in the payment code.
 */
function failingQuote(error: Error): PublishQuote {
  return {
    id: 'demo',
    costAnt: 0.42,
    costIsUpperBound: false,
    payments: 1,
    isFolder: true,
    address: PUBLISHED_ADDRESS,
    get raw(): null {
      throw error
    }
  }
}

/**
 * Runs on every load. The other finished torrents stay "not published", and
 * `hasPublished` is left alone so the first-publish confirmation can be seen.
 */
export async function seedAutonomiStates() {
  const store = useAutonomiStore()

  store.pins[DEMO_HASHES.sintel] = {
    status: 'pinned',
    address: PUBLISHED_ADDRESS,
    cost: 1.86,
    uploadedAt: new Date((DEMO_NOW - 3 * 24 * 3600) * 1000)
  }

  store.markUploading(DEMO_HASHES.bigBuckBunny)

  // Interrupted: an upload this session did not start, as after a restart.
  store.pins[DEMO_HASHES.cosmosLaundromat] = { status: 'uploading' }
  store.syncFromTorrents()

  await Promise.allSettled([
    // Stalled: paid, not fully stored, and free to finish.
    store.publish(DEMO_HASHES.tearsOfSteel, failingQuote(new PublishStalledError('demo', 0.42, 'Some parts could not be stored'))),
    // Failed.
    store.publish(DEMO_HASHES.sherlockHolmes, failingQuote(new Error('Payment failed: rejected in the wallet')))
  ])
}
