import { fetchAdminMemberDetail, setAdminManualPlatformStats } from './adminMemberDetail'
import { fetchAdminMembers } from './adminMembers'
import { fetchAdminPlatformAccounts } from './adminPlatformAccounts'

const QOJ_USERNAME_PATTERN = /^[A-Za-z0-9_.-]{1,50}$/
const MAX_SOLVED_COUNT = 100_000_000
const DEFAULT_DELAY_MS = 1000
export const DEFAULT_QOJ_BATCH_NOTE = '管理员浏览器统计 QOJ 过题数批量导入'

export interface QojImportTarget {
  profileId: string
  memberName: string
  externalId: string
  previousSolvedCount: number | null
  statUpdatedAt: string | null
}

export interface ParsedQojBatchEntry {
  username: string
  solvedCount: number
  observedAt: string
}

export interface ParsedQojBatchResult {
  entries: ParsedQojBatchEntry[]
  reportedErrors: string[]
}

export interface QojBatchPreviewRow {
  target: QojImportTarget
  nextSolvedCount: number | null
  delta: number | null
  observedAt: string | null
  status: 'ready' | 'missing'
}

export interface QojBatchUploadOutcome {
  profileId: string
  externalId: string
  status: 'uploaded' | 'failed'
  message: string
}

function normalizeSolvedCount(value: unknown, label: string): number {
  const num = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value
  if (typeof num !== 'number' || !Number.isSafeInteger(num) || num < 0 || num > MAX_SOLVED_COUNT) {
    throw new Error(`${label} 的过题数无效（必须为 0 到 ${MAX_SOLVED_COUNT} 的整数）。`)
  }
  return num
}

function normalizeObservedAt(value: unknown, fallbackIso: string): string {
  if (typeof value !== 'string' || !value.trim()) return fallbackIso
  const parsed = Date.parse(value)
  if (Number.isNaN(parsed)) {
    throw new Error(`观测时间格式无效：${value}`)
  }
  return new Date(parsed).toISOString()
}

function normalizeUsername(value: unknown): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!QOJ_USERNAME_PATTERN.test(trimmed)) {
    throw new Error(`包含非法的 QOJ 用户名：${trimmed || '(空)'}`)
  }
  return trimmed
}

export function buildQojBrowserCollectorSnippet(
  usernames: readonly string[],
  delayMs = DEFAULT_DELAY_MS,
): string {
  const sanitized = usernames
    .map((item) => item.trim())
    .filter((item) => QOJ_USERNAME_PATTERN.test(item))

  return `(async () => {
  if (location.origin !== 'https://qoj.ac') {
    console.error('请先在已登录的 https://qoj.ac 页面打开控制台后再运行本脚本。');
    return;
  }
  const users = ${JSON.stringify(sanitized)};
  const delayMs = ${Math.max(300, Math.min(10_000, Math.floor(delayMs)))};
  const re = /^Accepted\\s+problems\\s*[:：]\\s*([\\d,]+)\\s+problems?\\b/i;
  const results = [];
  const errors = [];
  for (let i = 0; i < users.length; i += 1) {
    const u = users[i];
    try {
      const res = await fetch('/user/profile/' + encodeURIComponent(u) + '?locale=en', {
        credentials: 'include',
      });
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const text = doc.body?.innerText || doc.body?.textContent || '';
      const hasLogout = Array.from(doc.querySelectorAll('a')).some(
        (a) => (a.textContent || '').trim().toLowerCase() === 'logout',
      );
      const isChallenge =
        /\\bJust a moment\\b|\\bChecking your browser\\b/i.test(text) ||
        Boolean(doc.querySelector('#challenge-form, .challenge-platform, [class*="cf-chl-"]'));
      if (isChallenge) {
        errors.push(u + ': 触发 Cloudflare 验证，请刷新 qoj.ac 完成验证后重试');
      } else if (!hasLogout || doc.querySelector('#form-login')) {
        errors.push(u + ': QOJ 登录态失效，请先重新登录 qoj.ac');
      } else if (!res.ok) {
        errors.push(u + ': HTTP ' + res.status);
      } else {
        const heading = Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6'))
          .map((el) => (el.textContent || '').trim())
          .find((t) => re.test(t));
        const m = heading && heading.match(re);
        if (!m) {
          errors.push(u + ': 未找到 Accepted problems 标题');
        } else {
          const solvedCount = Number(m[1].replaceAll(',', ''));
          results.push({ username: u, solvedCount, observedAt: new Date().toISOString() });
          console.log('[' + (i + 1) + '/' + users.length + '] ' + u + ' => ' + solvedCount);
        }
      }
    } catch (e) {
      errors.push(u + ': ' + (e && e.message ? e.message : '请求失败'));
    }
    if (i < users.length - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  const output = JSON.stringify(
    { schema: 'usts-qoj-batch/v1', observedAt: new Date().toISOString(), results, errors },
    null,
    2,
  );
  console.log(output);
  if (typeof copy === 'function') {
    copy(output);
    console.log('统计结果已复制到剪贴板，请回到站点后台粘贴导入。');
  } else if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(output).catch(() => {});
    console.log('统计完成，请复制上方 JSON 并回到站点后台粘贴导入。');
  }
})();`
}

export function parseQojBatchImportInput(
  rawText: string,
  nowIso = new Date().toISOString(),
): ParsedQojBatchResult {
  const trimmed = rawText.trim()
  if (!trimmed) {
    throw new Error('请先粘贴 QOJ 统计结果（JSON 或每行「用户名: 题数」）。')
  }

  const deduped = new Map<string, ParsedQojBatchEntry>()
  const reportedErrors: string[] = []

  const addEntry = (username: string, solvedCount: number, observedAt: string) => {
    const key = username.toLowerCase()
    const existing = deduped.get(key)
    if (existing && existing.solvedCount !== solvedCount) {
      throw new Error(
        `账号 ${username} 出现重复且冲突的题数（${existing.solvedCount} 与 ${solvedCount}）。`,
      )
    }
    deduped.set(key, { username, solvedCount, observedAt })
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      throw new Error('JSON 格式无法解析，请确认完整复制了控制台输出的 JSON 内容。')
    }

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item || typeof item !== 'object') {
          throw new Error('JSON 数组元素必须为对象（包含 username 和 solvedCount）。')
        }
        const record = item as Record<string, unknown>
        const username = normalizeUsername(record.username ?? record.externalId)
        const solvedCount = normalizeSolvedCount(record.solvedCount ?? record.solved, username)
        const observedAt = normalizeObservedAt(record.observedAt, nowIso)
        addEntry(username, solvedCount, observedAt)
      }
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>
      if (Array.isArray(root.errors)) {
        for (const err of root.errors) {
          if (typeof err === 'string' && err.trim()) {
            reportedErrors.push(err.trim())
          }
        }
      }

      if (Array.isArray(root.results)) {
        const batchObservedAt = normalizeObservedAt(root.observedAt, nowIso)
        for (const item of root.results) {
          if (!item || typeof item !== 'object') {
            throw new Error('results 中的每一项必须包含 username 和 solvedCount。')
          }
          const record = item as Record<string, unknown>
          const username = normalizeUsername(record.username ?? record.externalId)
          const solvedCount = normalizeSolvedCount(record.solvedCount ?? record.solved, username)
          const observedAt = normalizeObservedAt(record.observedAt, batchObservedAt)
          addEntry(username, solvedCount, observedAt)
        }
      } else {
        for (const [rawKey, rawVal] of Object.entries(root)) {
          if (rawKey === 'schema' || rawKey === 'observedAt' || rawKey === 'errors') continue
          const username = normalizeUsername(rawKey)
          const solvedCount = normalizeSolvedCount(rawVal, username)
          addEntry(username, solvedCount, nowIso)
        }
      }
    } else {
      throw new Error('不支持的 JSON 结构。')
    }
  } else {
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const match = line.match(/^([A-Za-z0-9_.-]{1,50})\s*(?:[:：,，\t]|=>|\s)\s*(\d+)$/)
      if (!match) {
        throw new Error(`无法解析该行：「${line}」（支持「用户名: 题数」格式或控制台 JSON）。`)
      }
      const username = normalizeUsername(match[1])
      const solvedCount = normalizeSolvedCount(match[2], username)
      addEntry(username, solvedCount, nowIso)
    }
  }

  if (deduped.size === 0) {
    throw new Error('未在输入中解析出任何有效的 QOJ 过题数记录。')
  }

  return {
    entries: Array.from(deduped.values()),
    reportedErrors,
  }
}

export function buildQojBatchPreviewRows(
  targets: readonly QojImportTarget[],
  entries: readonly ParsedQojBatchEntry[],
): {
  rows: QojBatchPreviewRow[]
  unmatchedUsernames: string[]
} {
  const byUsername = new Map<string, ParsedQojBatchEntry>()
  for (const entry of entries) {
    byUsername.set(entry.username.toLowerCase(), entry)
  }

  const matchedKeys = new Set<string>()
  const rows: QojBatchPreviewRow[] = targets.map((target) => {
    const key = target.externalId.toLowerCase()
    const matched = byUsername.get(key)
    if (!matched) {
      return {
        target,
        nextSolvedCount: null,
        delta: null,
        observedAt: null,
        status: 'missing',
      }
    }
    matchedKeys.add(key)
    return {
      target,
      nextSolvedCount: matched.solvedCount,
      delta:
        target.previousSolvedCount === null
          ? null
          : matched.solvedCount - target.previousSolvedCount,
      observedAt: matched.observedAt,
      status: 'ready',
    }
  })

  const unmatchedUsernames = entries
    .filter((entry) => !matchedKeys.has(entry.username.toLowerCase()))
    .map((entry) => entry.username)

  return { rows, unmatchedUsernames }
}

export async function fetchVerifiedQojImportTargets(): Promise<QojImportTarget[]> {
  const [members, accounts] = await Promise.all([fetchAdminMembers(), fetchAdminPlatformAccounts()])

  const activeMembers = new Map(
    members
      .filter((member) => member.role === 'member' && member.status === 'active')
      .map((member) => [member.id, member]),
  )

  const matchedAccounts = accounts.filter(
    (account) =>
      account.platform === 'qoj' &&
      account.status === 'verified' &&
      activeMembers.has(account.profileId) &&
      QOJ_USERNAME_PATTERN.test(account.externalId.trim()),
  )

  const seenProfileIds = new Set<string>()
  const uniqueAccounts = matchedAccounts.filter((account) => {
    if (seenProfileIds.has(account.profileId)) return false
    seenProfileIds.add(account.profileId)
    return true
  })

  const details = await Promise.all(
    uniqueAccounts.map(async (account) => {
      const detail = await fetchAdminMemberDetail(account.profileId)
      const qojPlatform = detail?.platforms.find((item) => item.platform === 'qoj')
      const member = activeMembers.get(account.profileId)
      return {
        profileId: account.profileId,
        memberName: member?.name ?? account.memberName,
        externalId: account.externalId.trim(),
        previousSolvedCount: qojPlatform?.solvedCount ?? null,
        statUpdatedAt: qojPlatform?.statUpdatedAt ?? null,
      } satisfies QojImportTarget
    }),
  )

  details.sort((a, b) => a.externalId.toLowerCase().localeCompare(b.externalId.toLowerCase()))
  return details
}

export async function uploadQojBatchEntries(
  rows: readonly QojBatchPreviewRow[],
  note: string,
): Promise<QojBatchUploadOutcome[]> {
  const normalizedNote = note.trim()
  if (!normalizedNote || normalizedNote.length > 500) {
    throw new Error('审计备注长度必须在 1 到 500 个字符之间。')
  }

  const readyRows = rows.filter(
    (row): row is QojBatchPreviewRow & { nextSolvedCount: number; observedAt: string } =>
      row.status === 'ready' && row.nextSolvedCount !== null && row.observedAt !== null,
  )

  const outcomes: QojBatchUploadOutcome[] = []
  for (const row of readyRows) {
    try {
      await setAdminManualPlatformStats(
        row.target.profileId,
        'qoj',
        {
          currentRating: null,
          maxRating: null,
          solvedCount: row.nextSolvedCount,
          sourceObservedAt: row.observedAt,
          note: normalizedNote,
        },
        row.target.statUpdatedAt,
      )
      outcomes.push({
        profileId: row.target.profileId,
        externalId: row.target.externalId,
        status: 'uploaded',
        message:
          row.target.previousSolvedCount === row.nextSolvedCount ? '已刷新新鲜度' : '已上传更新',
      })
    } catch (error) {
      outcomes.push({
        profileId: row.target.profileId,
        externalId: row.target.externalId,
        status: 'failed',
        message: error instanceof Error ? error.message : '上传失败',
      })
    }
  }

  return outcomes
}
