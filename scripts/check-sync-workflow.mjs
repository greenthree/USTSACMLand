import { readFileSync } from 'node:fs'

const workflowUrl = new URL('../.github/workflows/sync-stats.yml', import.meta.url)
const workflow = readFileSync(workflowUrl, 'utf8')

if (/cron:\s*['"]\*\/5/.test(workflow)) {
  throw new Error(
    'GitHub must not run a second automatic five-minute queue dispatcher alongside the database cron.',
  )
}
if (!/options:\s*[\s\S]*?- queue/.test(workflow)) {
  throw new Error('The synchronization workflow must retain a manual queue recovery scope.')
}

const defaultBranchGuard =
  "if: github.repository == 'greenthree/USTSACMLand' && github.ref == format('refs/heads/{0}', github.event.repository.default_branch)"
if (!workflow.includes(defaultBranchGuard)) {
  throw new Error(
    'The synchronization workflow must reject secret-bearing runs outside the canonical repository default branch.',
  )
}
if (!/environment:\s*\n\s+name:\s+production-operations/.test(workflow)) {
  throw new Error(
    'The synchronization workflow must release production secrets only through the protected production-operations environment.',
  )
}

const forbiddenRetryFlags = [
  { label: '--retry', pattern: /--retry(?:[=\s]|$)/ },
  { label: '--retry-all-errors', pattern: /--retry-all-errors/ },
]
for (const flag of forbiddenRetryFlags) {
  if (flag.pattern.test(workflow)) {
    throw new Error(
      `Sync workflow must not contain ${flag.label}; the POST is not transport-idempotent and the durable queue owns the single logical retry.`,
    )
  }
}

const postCount = workflow.match(/--request POST/g)?.length ?? 0
if (postCount !== 1 || !workflow.includes('/functions/v1/sync-stats')) {
  throw new Error(
    'Sync workflow must contain exactly one explicit POST to the sync-stats function.',
  )
}

if (
  !workflow.includes('Sync page $page_number summary: $safe_summary') ||
  !workflow.includes('.byPlatform // []') ||
  !workflow.includes('hasMore: (.nextCursor != null)')
) {
  throw new Error('Sync workflow must log the sanitized paginated platform summary.')
}

for (const paginationInvariant of [
  'if $scope == "queue" then {} else {batch_size: 3}',
  'if $scope == "queue" or $cursor == "" then {} else {cursor: ($cursor | tonumber)} end',
  'next_cursor="$(jq -r \'.nextCursor // empty\' response.json)"',
  'Sync pagination did not advance.',
  'Sync pagination exceeded $max_pages pages.',
  'had_failures=1',
  'select((.status < 200 or .status >= 300) or .body.status == "failed")',
  'failed_total=$((failed_total + failed_count))',
  'Sync request completed all pages with $failed_total failed member result(s).',
]) {
  if (!workflow.includes(paginationInvariant)) {
    throw new Error(`Sync workflow is missing pagination invariant: ${paginationInvariant}`)
  }
}

if (/\.error\.message/.test(workflow)) {
  throw new Error('Sync workflow must not print raw adapter error messages to public logs.')
}

if (
  !workflow.includes("github.event.schedule == '0 0 * * 2' && 'xcpc_elo'") ||
  workflow.includes("'xcpc_elo,qoj'")
) {
  throw new Error(
    'Tuesday automatic cron must schedule only xcpc_elo while QOJ automatic cron is paused for local admin upload.',
  )
}

console.log(
  'Verified protected default-branch secret release, single-dispatch pagination, durable queue retry ownership, paused QOJ cron, and sanitized summary logging.',
)
