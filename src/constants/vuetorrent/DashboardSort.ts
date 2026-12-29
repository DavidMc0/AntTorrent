import { SortOptions } from '@/constants/qbit'
import { DashboardProperty } from './DashboardProperty'

/** Columns whose sort option isn't simply the property's own name. `null`: can't be sorted. */
const exceptions: Partial<Record<DashboardProperty, SortOptions | null>> = {
  [DashboardProperty.AVG_DOWNLOAD_SPEED]: SortOptions.AVG_DOWNLOAD_SPEED,
  [DashboardProperty.AVG_UPLOAD_SPEED]: SortOptions.AVG_UPLOAD_SPEED,
  [DashboardProperty.COMPLETED_ON]: SortOptions.COMPLETION_ON,
  [DashboardProperty.DOWNLOAD_LIMIT]: SortOptions.DL_LIMIT,
  [DashboardProperty.DOWNLOAD_SPEED]: SortOptions.DLSPEED,
  [DashboardProperty.GLOBAL_SPEED]: SortOptions.GLOBALSPEED,
  [DashboardProperty.GLOBAL_VOLUME]: SortOptions.GLOBALVOLUME,
  [DashboardProperty.INACTIVE_SEEDING_TIME_LIMIT]: null,
  [DashboardProperty.PEERS]: SortOptions.NUM_LEECHS,
  [DashboardProperty.SEEDS]: SortOptions.NUM_SEEDS,
  [DashboardProperty.UPLOAD_LIMIT]: SortOptions.UP_LIMIT,
  [DashboardProperty.UPLOAD_SPEED]: SortOptions.UPSPEED
}

export function sortOptionOf(property: DashboardProperty): SortOptions | null {
  const exception = exceptions[property]
  return exception === undefined ? (property as string as SortOptions) : exception
}
