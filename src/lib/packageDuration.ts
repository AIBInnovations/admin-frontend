/**
 * How a package's duration is shown to admins.
 *
 * Mirrors the app's `formatPlanDuration` (lib/core/utils/package_plans.dart) so
 * the admin panel and the student app describe a plan the same way.
 */

interface WithDurations {
  duration_days: number
  tiers?: { duration_days: number }[] | null
}

/** "6 months", "1 year", "2 years", "45 days". */
export function formatPackageDuration(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return ''
  const years = Math.round(days / 365)
  if (years >= 1 && Math.abs(days - years * 365) <= 10) {
    return `${years} ${years === 1 ? 'year' : 'years'}`
  }
  const months = Math.round(days / 30.4375)
  if (months >= 1 && Math.abs(days - months * 30.4375) <= 5) {
    return `${months} ${months === 1 ? 'month' : 'months'}`
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

/**
 * Distinct plan durations, shortest first. A package with tiers has one
 * duration per tier (several tiers may share one); a package without tiers has
 * its own `duration_days`.
 */
export function packageDurations(pkg: WithDurations): number[] {
  const days =
    pkg.tiers && pkg.tiers.length > 0 ? pkg.tiers.map((t) => t.duration_days) : [pkg.duration_days]
  return [...new Set(days)].sort((a, b) => a - b)
}

/**
 * Compact form for table cells: "6 months" when every plan has the same
 * duration (never "6 months – 6 months"), otherwise "6 months – 1 year".
 */
export function formatPackageDurationRange(pkg: WithDurations): string {
  const d = packageDurations(pkg)
  if (d.length === 1) return formatPackageDuration(d[0])
  return `${formatPackageDuration(d[0])} – ${formatPackageDuration(d[d.length - 1])}`
}

/**
 * Full form for detail views: every distinct duration ("6 months, 1 year"), with
 * the exact day count when there is only one ("6 months (180 days)").
 */
export function formatPackageDurationList(pkg: WithDurations): string {
  const d = packageDurations(pkg)
  if (d.length === 1) {
    const label = formatPackageDuration(d[0])
    return label.endsWith('days') || label.endsWith('day') ? label : `${label} (${d[0]} days)`
  }
  return d.map(formatPackageDuration).join(', ')
}
