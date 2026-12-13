#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'

const DEFAULT_SITE_URL = 'https://ustsacm.fun'
const QOJ_ORIGIN = 'https://qoj.ac'
const QOJ_USERNAME_PATTERN = /^[A-Za-z0-9_.-]{1,50}$/
const ACCEPTED_HEADING_PATTERN = /^Accepted\s+problems\s*[:：]\s*([\d,]+)\s+problems?\b/i
const DEFAULT_NOTE = '本地浏览器核对 QOJ 过题数上传'
const DEFAULT_DELAY_MS = 1500
const MIN_DELAY_MS = 300
const MAX_DELAY_MS = 30_000
const DEFAULT_LOGIN_TIMEOUT_SEC = 300
const MIN_LOGIN_TIMEOUT_SEC = 30
const MAX_LOGIN_TIMEOUT_SEC = 900
const CHALLENGE_WAIT_TIMEOUT_MS = 120_000
const WRITE_BATCH_LIMIT = 25
const WRITE_BATCH_COOLDOWN_MS = 61_000
const PROXY_BOOTSTRAP_ENV = 'LOCAL_QOJ_SYNC_PROXY_BOOTSTRAPPED'

export function parseDotEnv(content) {
  const result = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1)
    }
    result[key] = value
  }
  return result
}

export function loadLocalEnvFiles(cwd = process.cwd()) {
  const merged = {}
  for (const filename of ['.env', '.env.local']) {
    const filepath = resolve(cwd, filename)
    if (!existsSync(filepath)) continue
    Object.assign(merged, parseDotEnv(readFileSync(filepath, 'utf8')))
  }
  return merged
}

export function normalizeProxyUrl(rawProxy) {
  if (typeof rawProxy !== 'string') return null
  let candidate = rawProxy.trim()
  if (!candidate) return null

  // Windows Internet Settings may encode per-protocol entries like:
  // "http=127.0.0.1:7890;https=127.0.0.1:7890;socks=127.0.0.1:7891"
  if (candidate.includes('=')) {
    const entries = new Map()
    for (const segment of candidate.split(';')) {
      const eq = segment.indexOf('=')
      if (eq <= 0) continue
      const scheme = segment.slice(0, eq).trim().toLowerCase()
      const target = segment.slice(eq + 1).trim()
      if (scheme && target) entries.set(scheme, target)
    }
    candidate = entries.get('https') || entries.get('http') || ''
    if (!candidate) return null
  }

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `http://${candidate}`
  }

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (!parsed.hostname) return null
    return parsed.origin
  } catch {
    return null
  }
}

export function parseWindowsRegistryProxy(regOutput) {
  if (typeof regOutput !== 'string' || !regOutput) return null
  const enabledMatch = regOutput.match(/^\s*ProxyEnable\s+REG_DWORD\s+(0x[0-9a-fA-F]+|\d+)/m)
  if (!enabledMatch) return null
  const enabledValue = Number.parseInt(enabledMatch[1], enabledMatch[1].startsWith('0x') ? 16 : 10)
  if (enabledValue !== 1) return null

  const serverMatch = regOutput.match(/^\s*ProxyServer\s+REG_SZ\s+(.+)$/m)
  if (!serverMatch) return null
  return normalizeProxyUrl(serverMatch[1])
}

function detectWindowsSystemProxy() {
  if (process.platform !== 'win32') return null
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 },
    )
    return parseWindowsRegistryProxy(output)
  } catch {
    return null
  }
}

export function supabaseStorageKeyFromUrl(supabaseUrl) {
  const parsed = new URL(supabaseUrl)
  const projectRef = parsed.hostname.split('.')[0]
  if (!projectRef) {
    throw new Error(`无法从 Supabase URL 解析项目标识：${supabaseUrl}`)
  }
  return `sb-${projectRef}-auth-token`
}

export function parseSupabaseStoredSession(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return null
  try {
    const parsed = JSON.parse(rawValue)
    const session =
      parsed && typeof parsed === 'object' && parsed.currentSession ? parsed.currentSession : parsed
    if (
      session &&
      typeof session === 'object' &&
      typeof session.access_token === 'string' &&
      session.access_token.length > 0 &&
      typeof session.refresh_token === 'string' &&
      session.refresh_token.length > 0
    ) {
      return {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
      }
    }
    return null
  } catch {
    return null
  }
}

function parsePositiveIntOption(flag, rawValue, min, max) {
  if (!rawValue || !/^\d+$/.test(rawValue)) {
    throw new Error(`${flag} 需要传入整数（范围 ${min}..${max}）。`)
  }
  const parsed = Number.parseInt(rawValue, 10)
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${flag} 超出允许范围（${min}..${max}）：${rawValue}`)
  }
  return parsed
}

function normalizeSiteUrl(rawValue) {
  const trimmed = (rawValue ?? '').trim().replace(/\/+$/, '')
  if (!trimmed) throw new Error('--site-url 不能为空。')
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`--site-url 不是合法 URL：${rawValue}`)
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('--site-url 仅允许 HTTPS 地址或本机 localhost。')
  }
  return parsed.origin
}

export function parseCliArgs(argv) {
  const options = {
    apply: false,
    help: false,
    includeSuspended: false,
    only: null,
    note: DEFAULT_NOTE,
    delayMs: DEFAULT_DELAY_MS,
    loginTimeoutSec: DEFAULT_LOGIN_TIMEOUT_SEC,
    channel: null,
    siteUrl: DEFAULT_SITE_URL,
    proxy: null,
    noProxy: false,
    supabaseUrl: null,
    supabaseAnonKey: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    switch (arg) {
      case '--help':
      case '-h':
        options.help = true
        break
      case '--apply':
        options.apply = true
        break
      case '--dry-run':
        options.apply = false
        break
      case '--include-suspended':
        options.includeSuspended = true
        break
      case '--only': {
        const value = argv[++i]
        if (!value) throw new Error('--only 需要传入逗号分隔的 QOJ 用户名。')
        const usernames = value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
        if (usernames.length === 0) {
          throw new Error('--only 至少需要包含一个有效 QOJ 用户名。')
        }
        for (const username of usernames) {
          if (!QOJ_USERNAME_PATTERN.test(username)) {
            throw new Error(`--only 包含非法 QOJ 用户名格式：${username}`)
          }
        }
        options.only = usernames
        break
      }
      case '--note': {
        const value = (argv[++i] ?? '').trim()
        if (!value || value.length > 500) {
          throw new Error('--note 审计备注长度必须在 1 到 500 个字符之间。')
        }
        options.note = value
        break
      }
      case '--delay-ms':
        options.delayMs = parsePositiveIntOption(
          '--delay-ms',
          argv[++i],
          MIN_DELAY_MS,
          MAX_DELAY_MS,
        )
        break
      case '--login-timeout-sec':
        options.loginTimeoutSec = parsePositiveIntOption(
          '--login-timeout-sec',
          argv[++i],
          MIN_LOGIN_TIMEOUT_SEC,
          MAX_LOGIN_TIMEOUT_SEC,
        )
        break
      case '--channel': {
        const value = (argv[++i] ?? '').trim()
        if (!value || !/^(chrome|msedge|chromium)$/.test(value)) {
          throw new Error('--channel 仅支持 chrome、msedge 或 chromium。')
        }
        options.channel = value
        break
      }
      case '--site-url':
        options.siteUrl = normalizeSiteUrl(argv[++i])
        break
      case '--proxy': {
        const normalized = normalizeProxyUrl(argv[++i] ?? '')
        if (!normalized)
          throw new Error('--proxy 需要合法的 HTTP(S) 代理地址，例如 http://127.0.0.1:7890。')
        options.proxy = normalized
        break
      }
      case '--no-proxy':
        options.noProxy = true
        break
      case '--url': {
        const value = (argv[++i] ?? '').trim()
        if (!value) throw new Error('--url 不能为空。')
        options.supabaseUrl = value
        break
      }
      case '--anon-key': {
        const value = (argv[++i] ?? '').trim()
        if (!value) throw new Error('--anon-key 不能为空。')
        options.supabaseAnonKey = value
        break
      }
      default:
        throw new Error(`未知参数：${arg}（使用 --help 查看帮助）`)
    }
  }

  return options
}

export function selectVerifiedQojTargets(members, accounts, options = {}) {
  const includeSuspended = options.includeSuspended === true
  const onlySet =
    Array.isArray(options.only) && options.only.length > 0
      ? new Set(options.only.map((item) => item.toLowerCase()))
      : null

  const eligibleMembers = new Map()
  for (const member of members ?? []) {
    if (!member || typeof member !== 'object') continue
    if (member.role !== 'member') continue
    const reviewStatus = member.review_status
    if (reviewStatus !== 'approved' && !(includeSuspended && reviewStatus === 'suspended')) {
      continue
    }
    if (typeof member.id === 'string' && member.id.length > 0) {
      eligibleMembers.set(member.id, member)
    }
  }

  const seenProfiles = new Set()
  const targets = []
  for (const account of accounts ?? []) {
    if (!account || typeof account !== 'object') continue
    if (account.platform !== 'qoj' || account.status !== 'verified') continue
    const profileId = account.profile_id
    if (typeof profileId !== 'string' || !eligibleMembers.has(profileId)) continue
    if (seenProfiles.has(profileId)) continue

    const externalId = typeof account.external_id === 'string' ? account.external_id.trim() : ''
    if (!QOJ_USERNAME_PATTERN.test(externalId)) continue
    if (onlySet && !onlySet.has(externalId.toLowerCase())) continue

    seenProfiles.add(profileId)
    targets.push({
      profileId,
      externalId,
      accountId: Number(account.id),
      reviewStatus: eligibleMembers.get(profileId).review_status,
    })
  }

  targets.sort((a, b) => a.externalId.toLowerCase().localeCompare(b.externalId.toLowerCase()))
  return targets
}

export function extractQojProfileDetail(detailRows) {
  const row = (detailRows ?? []).find((candidate) => candidate && candidate.platform === 'qoj')
  if (!row) {
    return {
      solvedCount: null,
      statUpdatedAt: null,
      statStatus: 'missing',
      sourceVersion: null,
      lastSuccessAt: null,
    }
  }
  return {
    solvedCount:
      typeof row.solved_count === 'number' && Number.isInteger(row.solved_count)
        ? row.solved_count
        : null,
    statUpdatedAt: typeof row.stat_updated_at === 'string' ? row.stat_updated_at : null,
    statStatus: typeof row.stat_status === 'string' ? row.stat_status : 'missing',
    sourceVersion: typeof row.source_version === 'string' ? row.source_version : null,
    lastSuccessAt: typeof row.last_success_at === 'string' ? row.last_success_at : null,
  }
}

export function parseAcceptedCountFromHeadings(headings) {
  for (const rawHeading of headings ?? []) {
    if (typeof rawHeading !== 'string') continue
    const match = rawHeading.trim().match(ACCEPTED_HEADING_PATTERN)
    if (!match) continue
    const parsed = Number(match[1].replaceAll(',', ''))
    if (Number.isSafeInteger(parsed) && parsed >= 0) {
      return parsed
    }
  }
  return null
}

export function evaluateQojProfileSnapshot(snapshot, expectedUsername) {
  if (!snapshot || typeof snapshot !== 'object') {
    return { ok: false, reason: 'schema_changed', message: '页面检查结果为空' }
  }
  if (snapshot.challenge) {
    return { ok: false, reason: 'challenge', message: '遇到 Cloudflare 反机器人验证' }
  }
  if (snapshot.isLogin || !snapshot.hasLogout) {
    return { ok: false, reason: 'auth_expired', message: 'QOJ 登录态已失效' }
  }
  if (snapshot.rateLimited || snapshot.responseStatus === 429) {
    return { ok: false, reason: 'rate_limited', message: '触发 QOJ 频率限制 (HTTP 429)' }
  }
  if (snapshot.notFound || snapshot.responseStatus === 404) {
    return { ok: false, reason: 'not_found', message: 'QOJ 用户主页不存在 (404)' }
  }
  if (typeof snapshot.responseStatus === 'number' && snapshot.responseStatus >= 400) {
    return {
      ok: false,
      reason: 'http_error',
      message: `QOJ 页面返回 HTTP ${snapshot.responseStatus}`,
    }
  }
  if (
    typeof snapshot.profileUsername !== 'string' ||
    snapshot.profileUsername.toLowerCase() !== expectedUsername.toLowerCase()
  ) {
    return { ok: false, reason: 'profile_mismatch', message: '跳转后的主页用户名与目标不一致' }
  }
  if (
    typeof snapshot.acceptedCount !== 'number' ||
    !Number.isSafeInteger(snapshot.acceptedCount) ||
    snapshot.acceptedCount < 0
  ) {
    return {
      ok: false,
      reason: 'schema_changed',
      message: '未找到 Accepted problems 题数标题',
    }
  }
  return { ok: true, acceptedCount: snapshot.acceptedCount }
}

export function buildManualStatsRpcPayload(target, observedCount, observedAt, note) {
  if (!Number.isSafeInteger(observedCount) || observedCount < 0 || observedCount > 100_000_000) {
    throw new Error(`非法 QOJ 过题数：${String(observedCount)}`)
  }
  const normalizedNote = typeof note === 'string' ? note.trim() : ''
  if (!normalizedNote || normalizedNote.length > 500) {
    throw new Error('审计备注长度必须在 1 到 500 个字符之间。')
  }
  return {
    target_profile_id: target.profileId,
    target_platform: 'qoj',
    manual_current_rating: null,
    manual_max_rating: null,
    manual_solved_count: observedCount,
    manual_source_observed_at: observedAt,
    manual_note: normalizedNote,
    expected_stat_updated_at: target.statUpdatedAt ?? null,
  }
}

export function formatDiffSummary(results) {
  const lines = [
    '',
    '序号 | QOJ 账号                 | 原题数 | 现题数 | 变化  | 状态',
    '-----+--------------------------+--------+--------+-------+------------------------------',
  ]
  results.forEach((item, index) => {
    const seq = String(index + 1).padStart(4, ' ')
    const username = item.externalId.slice(0, 24).padEnd(24, ' ')
    const prev = item.previousSolvedCount === null ? '--' : String(item.previousSolvedCount)
    const next = item.observedCount === null ? '--' : String(item.observedCount)
    const delta =
      item.previousSolvedCount !== null && item.observedCount !== null
        ? item.observedCount - item.previousSolvedCount >= 0
          ? `+${item.observedCount - item.previousSolvedCount}`
          : String(item.observedCount - item.previousSolvedCount)
        : '--'
    const status = item.ok ? item.uploadStatus || '待上传' : `跳过 (${item.message})`
    lines.push(
      `${seq} | ${username} | ${prev.padStart(6, ' ')} | ${next.padStart(6, ' ')} | ${delta.padStart(5, ' ')} | ${status}`,
    )
  })
  return lines.join('\n')
}

function printHelp() {
  console.log(`本地 QOJ 过题数统计与上传脚本（复用管理员 manual stats 审计通道）

用法：
  node scripts/local-qoj-sync.mjs [选项]

选项：
  --dry-run                默认模式：仅在本地浏览器统计并打印差异预览，不写入数据库
  --apply                  正式模式：统计完成后逐条调用 admin_set_manual_platform_stats 上传
  --only <u1,u2>           仅统计指定的 QOJ 用户名（逗号分隔）
  --include-suspended      包含已停用成员的已验证 QOJ 账号（默认仅同步已审核活跃成员）
  --note <文本>            审计备注（1-500 字符，默认：${DEFAULT_NOTE}）
  --delay-ms <毫秒>        每个主页之间的访问间隔（默认 ${DEFAULT_DELAY_MS}，范围 ${MIN_DELAY_MS}..${MAX_DELAY_MS}）
  --login-timeout-sec <秒> 等待手动登录的最长秒数（默认 ${DEFAULT_LOGIN_TIMEOUT_SEC}）
  --channel <浏览器>       指定浏览器通道（chrome / msedge / chromium），默认自动探测
  --site-url <站点 URL>    站点管理员登录地址前缀（默认 ${DEFAULT_SITE_URL}）
  --proxy <代理 URL>       显式指定 HTTP(S) 代理（默认自动读取环境变量或 Windows 系统代理）
  --no-proxy               禁用自动代理检测，强制直连
  --url <Supabase URL>     覆盖 VITE_SUPABASE_URL
  --anon-key <Anon Key>    覆盖 VITE_SUPABASE_ANON_KEY
  -h, --help               显示此帮助信息

环境变量（自动读取 .env / .env.local）：
  VITE_SUPABASE_URL        Supabase 项目 URL
  VITE_SUPABASE_ANON_KEY   Supabase 公开 Anon Key（无需 service_role key）`)
}

async function maybeBootstrapProxy(options) {
  if (options.noProxy || process.env[PROXY_BOOTSTRAP_ENV] === '1') {
    return false
  }
  const envProxy = normalizeProxyUrl(
    process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      '',
  )
  const detectedProxy = options.proxy || envProxy || detectWindowsSystemProxy()
  if (!detectedProxy) return false

  const alreadyConfigured =
    process.env.NODE_USE_ENV_PROXY === '1' &&
    normalizeProxyUrl(process.env.HTTPS_PROXY || '') === detectedProxy

  if (alreadyConfigured) return false

  console.log(`已自动检测到代理 ${detectedProxy}，启用 Node 代理透传后启动...`)
  const exitCode = await new Promise((resolveExit, rejectExit) => {
    const child = spawn(process.execPath, process.argv.slice(1), {
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_USE_ENV_PROXY: '1',
        HTTPS_PROXY: detectedProxy,
        HTTP_PROXY: detectedProxy,
        [PROXY_BOOTSTRAP_ENV]: '1',
      },
    })
    child.on('error', rejectExit)
    child.on('close', (code) => resolveExit(code ?? 1))
  })
  process.exitCode = exitCode
  return true
}

async function inspectQojPage(page, responseStatus = null) {
  const pathname = new URL(page.url()).pathname.replace(/\/+$/, '') || '/'
  const profileMatch = pathname.match(/^\/user\/profile\/([^/]+)$/)
  let profileUsername = null
  if (profileMatch) {
    try {
      profileUsername = decodeURIComponent(profileMatch[1])
    } catch {
      profileUsername = null
    }
  }
  const linkTexts = await page.locator('a').allTextContents()
  const hasLogout = linkTexts.some((text) => text.trim().toLowerCase() === 'logout')
  const isLogin =
    pathname === '/login' || (await page.locator('#form-login, #input-password').count()) > 0
  const pageText = await page
    .locator('body')
    .innerText()
    .catch(() => '')
  const notFound =
    /\b(?:user|profile)\s+(?:does not exist|not found)\b/i.test(pageText) ||
    /\b404\s+(?:Not Found|Page Not Found)\b/i.test(pageText)
  const challenge =
    /\bJust a moment\b|\bChecking your browser\b/i.test(pageText) ||
    (await page.locator('#challenge-form, .challenge-platform, [class*="cf-chl-"]').count()) > 0
  const headings = await page.locator('h1,h2,h3,h4,h5,h6').allTextContents()
  const acceptedCount = parseAcceptedCountFromHeadings(headings)

  return {
    pathname,
    profileUsername,
    isLogin,
    hasLogout,
    notFound,
    challenge,
    rateLimited: responseStatus === 429,
    responseStatus,
    acceptedCount,
  }
}

async function launchVisibleBrowser(preferredChannel) {
  const launchCandidates = preferredChannel
    ? [{ channel: preferredChannel === 'chromium' ? undefined : preferredChannel }]
    : [{ channel: undefined }, { channel: 'msedge' }, { channel: 'chrome' }]

  let lastError = null
  for (const candidate of launchCandidates) {
    try {
      return await chromium.launch({
        headless: false,
        ...(candidate.channel ? { channel: candidate.channel } : {}),
      })
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : String(error)
      if (!/executable doesn't exist|cannot find|not found|failed to launch/i.test(message)) {
        throw error
      }
    }
  }

  throw new Error(
    `无法启动本地浏览器（已尝试 Playwright Chromium / Edge / Chrome）。可先运行 npx playwright install chromium，或使用 --channel msedge / --channel chrome。原始错误：${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  )
}

async function waitForSiteAdminSession(browser, siteUrl, storageKey, timeoutSec) {
  const context = await browser.newContext({ locale: 'zh-CN' })
  try {
    const page = await context.newPage()
    await page.goto(`${siteUrl}/login`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    })

    console.log('\n步骤 1/2：已在本地打开临时浏览器（任务结束后自动登出并销毁会话）。')
    console.log(`请在浏览器窗口中登录站点管理员账号（${siteUrl}/login）并完成 Turnstile 验证。`)
    console.log(`登录成功后脚本会自动继续（最长等待 ${timeoutSec} 秒）...\n`)

    const deadline = Date.now() + timeoutSec * 1000
    while (Date.now() < deadline) {
      if (page.isClosed()) {
        throw new Error('浏览器窗口已被关闭，终止统计。')
      }
      try {
        const currentUrl = new URL(page.url())
        if (currentUrl.origin === siteUrl) {
          const rawSession = await page.evaluate(
            (key) => window.localStorage.getItem(key),
            storageKey,
          )
          const session = parseSupabaseStoredSession(rawSession)
          if (session) {
            console.log('已获取到站点管理员临时会话，正在校验权限并读取 QOJ 成员列表...')
            return session
          }
        }
      } catch {
        // Page navigation in progress; wait and inspect again.
      }
      await page.waitForTimeout(500)
    }

    throw new Error(`等待站点管理员登录超时（超过 ${timeoutSec} 秒）。`)
  } finally {
    await context.close()
  }
}

async function waitForQojManualLogin(page, timeoutSec) {
  console.log('\n步骤 2/2：已在独立临时浏览器上下文中打开 QOJ 登录页。')
  console.log('请在浏览器窗口中登录 QOJ 专用服务账号；如出现 Cloudflare 验证请手动完成。')
  console.log(`登录成功并出现 Logout 后脚本会自动开始统计（最长等待 ${timeoutSec} 秒）...\n`)

  const deadline = Date.now() + timeoutSec * 1000
  while (Date.now() < deadline) {
    if (page.isClosed()) {
      throw new Error('浏览器窗口已被关闭，终止统计。')
    }
    try {
      const state = await inspectQojPage(page)
      if (!state.challenge && !state.isLogin && state.hasLogout) {
        console.log('已检测到 QOJ 登录态（Logout），开始逐个统计已验证成员...')
        return
      }
    } catch {
      // Page navigation in progress; wait and inspect again.
    }
    await page.waitForTimeout(500)
  }

  throw new Error(`等待 QOJ 登录超时（超过 ${timeoutSec} 秒）。`)
}

async function waitIfProfileChallenged(page, externalId, initialState) {
  if (!initialState.challenge) return initialState

  console.log(
    `访问 ${externalId} 主页时触发了 Cloudflare 验证，请在浏览器中手动完成验证（最长等待 ${Math.floor(
      CHALLENGE_WAIT_TIMEOUT_MS / 1000,
    )} 秒）...`,
  )
  const deadline = Date.now() + CHALLENGE_WAIT_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (page.isClosed()) {
      throw new Error('浏览器窗口已被关闭，终止统计。')
    }
    await page.waitForTimeout(1000)
    try {
      const nextState = await inspectQojPage(page)
      if (!nextState.challenge) {
        return nextState
      }
    } catch {
      // Still settling after challenge redirect.
    }
  }
  return initialState
}

async function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.help) {
    printHelp()
    return
  }

  if (await maybeBootstrapProxy(options)) {
    return
  }

  const fileEnv = loadLocalEnvFiles()
  const supabaseUrl =
    options.supabaseUrl ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    fileEnv.VITE_SUPABASE_URL ||
    fileEnv.SUPABASE_URL
  const supabaseAnonKey =
    options.supabaseAnonKey ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    fileEnv.VITE_SUPABASE_ANON_KEY ||
    fileEnv.SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      '缺少 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY。请在 .env.local 配置，或通过 --url / --anon-key 传入（无需 service_role key）。',
    )
  }

  const storageKey = supabaseStorageKeyFromUrl(supabaseUrl)
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  let signedIn = false
  const browser = await launchVisibleBrowser(options.channel)
  try {
    const adminSession = await waitForSiteAdminSession(
      browser,
      options.siteUrl,
      storageKey,
      options.loginTimeoutSec,
    )
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: adminSession.accessToken,
      refresh_token: adminSession.refreshToken,
    })
    if (sessionError) {
      throw new Error(`初始化管理员会话失败：${sessionError.message}`)
    }
    signedIn = true

    const [membersRes, accountsRes] = await Promise.all([
      supabase.rpc('admin_list_members'),
      supabase.rpc('admin_list_platform_accounts'),
    ])
    if (membersRes.error) throw new Error(`读取成员列表失败：${membersRes.error.message}`)
    if (accountsRes.error) throw new Error(`读取平台账号列表失败：${accountsRes.error.message}`)

    const baseTargets = selectVerifiedQojTargets(membersRes.data, accountsRes.data, {
      includeSuspended: options.includeSuspended,
      only: options.only,
    })

    if (baseTargets.length === 0) {
      console.log('未找到符合条件的已验证 QOJ 成员，无需处理。')
      return
    }

    const targets = []
    for (const target of baseTargets) {
      const detailRes = await supabase.rpc('admin_get_member_detail', {
        target_profile_id: target.profileId,
      })
      if (detailRes.error) {
        throw new Error(`读取成员 QOJ 详情失败：${detailRes.error.message}`)
      }
      const qojDetail = extractQojProfileDetail(detailRes.data)
      targets.push({
        ...target,
        previousSolvedCount: qojDetail.solvedCount,
        statUpdatedAt: qojDetail.statUpdatedAt,
      })
    }

    console.log(
      `共匹配到 ${targets.length} 个已验证 QOJ 账号（当前模式：${
        options.apply ? '正式上传 --apply' : '预览 --dry-run'
      }）。`,
    )

    const results = []
    const qojContext = await browser.newContext({ locale: 'en-US' })
    try {
      const page = await qojContext.newPage()
      await page.goto(`${QOJ_ORIGIN}/login?locale=en`, {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      })
      await waitForQojManualLogin(page, options.loginTimeoutSec)

      for (let index = 0; index < targets.length; index += 1) {
        const target = targets[index]
        const profileUrl = `${QOJ_ORIGIN}/user/profile/${encodeURIComponent(target.externalId)}?locale=en`
        console.log(`[${index + 1}/${targets.length}] 正在读取 ${target.externalId} ...`)

        try {
          const response = await page.goto(profileUrl, {
            waitUntil: 'domcontentloaded',
            timeout: 30_000,
          })
          await page.waitForTimeout(500)
          const initialState = await inspectQojPage(page, response ? response.status() : null)
          const finalState = await waitIfProfileChallenged(page, target.externalId, initialState)
          const evaluated = evaluateQojProfileSnapshot(finalState, target.externalId)

          if (evaluated.ok) {
            results.push({
              ...target,
              ok: true,
              observedCount: evaluated.acceptedCount,
              observedAt: new Date().toISOString(),
              message: null,
              uploadStatus: null,
            })
          } else {
            results.push({
              ...target,
              ok: false,
              observedCount: null,
              observedAt: null,
              message: evaluated.message,
              uploadStatus: null,
            })
          }
        } catch (error) {
          results.push({
            ...target,
            ok: false,
            observedCount: null,
            observedAt: null,
            message: error instanceof Error ? error.message : '页面读取失败',
            uploadStatus: null,
          })
        }

        if (index < targets.length - 1) {
          await sleep(options.delayMs)
        }
      }
    } finally {
      await qojContext.close()
    }

    await browser.close()

    if (!options.apply) {
      console.log(formatDiffSummary(results))
      const readyCount = results.filter((item) => item.ok).length
      const failedCount = results.length - readyCount
      console.log(
        `\n预览完成：可上传 ${readyCount} 条，读取失败 ${failedCount} 条（未写入数据库）。`,
      )
      console.log('确认无误后，请加上 --apply 重新执行以正式上传：')
      console.log('  node scripts/local-qoj-sync.mjs --apply')
      return
    }

    let uploadedCount = 0
    let uploadFailedCount = 0
    let writesInWindow = 0

    for (const item of results) {
      if (!item.ok || item.observedCount === null || !item.observedAt) continue

      if (writesInWindow >= WRITE_BATCH_LIMIT) {
        console.log(
          `已达到单分钟写入保护阈值（${WRITE_BATCH_LIMIT} 条），等待 ${Math.ceil(
            WRITE_BATCH_COOLDOWN_MS / 1000,
          )} 秒后继续...`,
        )
        await sleep(WRITE_BATCH_COOLDOWN_MS)
        writesInWindow = 0
      }

      const payload = buildManualStatsRpcPayload(
        item,
        item.observedCount,
        item.observedAt,
        options.note,
      )
      const { error: uploadError } = await supabase.rpc('admin_set_manual_platform_stats', payload)
      writesInWindow += 1

      if (uploadError) {
        uploadFailedCount += 1
        item.uploadStatus = `上传失败 (${uploadError.message})`
      } else {
        uploadedCount += 1
        item.uploadStatus =
          item.previousSolvedCount === item.observedCount ? '已刷新新鲜度' : '已上传更新'
      }
    }

    console.log(formatDiffSummary(results))
    const skippedCount = results.filter((item) => !item.ok).length
    console.log(
      `\n上传完成：成功 ${uploadedCount} 条，上传失败 ${uploadFailedCount} 条，读取跳过 ${skippedCount} 条。`,
    )
    if (uploadFailedCount > 0 || skippedCount > 0) {
      process.exitCode = 1
    }
  } finally {
    if (browser.isConnected()) {
      await browser.close().catch(() => {})
    }
    if (signedIn) {
      await supabase.auth.signOut().catch(() => {})
    }
  }
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  main().catch((error) => {
    console.error(`执行失败：${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
