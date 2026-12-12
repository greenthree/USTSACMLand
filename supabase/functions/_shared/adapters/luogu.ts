import { DOMParser } from 'deno-dom'
import { fetchJson, type FetchWithRetryOptions, HttpError, toAdapterHttpError } from '../http.ts'
import { type AdapterResult, failure, type PlatformAdapter, success } from './types.ts'

interface LuoguPassedProblem {
  pid?: unknown
}

interface LuoguPracticePageResponse {
  template?: unknown
  data?: {
    errorCode?: unknown
    privacy?: unknown
    user?: {
      uid?: unknown
      passedProblemCount?: unknown
    } | null
    passed?: unknown
  } | null
}

export interface LuoguPracticeSummary {
  solvedCount: number
  problemIds: string[]
  totalPassedProblems: number
  passedProblemCount: number
}

export interface LuoguSyncState {
  accountId: string
  boundaryRecordId: null
  boundarySubmitTime: null
  totalRecords: null
  problemIds: string[]
  lastFullSyncAt: string
}

export interface LuoguTransport {
  fetchPracticePage(accountId: string, signal?: AbortSignal): Promise<unknown>
}

export interface LuoguAdapterOptions {
  transport?: LuoguTransport | null
  now?: () => Date
}

const ORIGIN = 'https://www.luogu.com.cn'
const MAX_STATE_PROBLEMS = 100_000
const COUNTED_PROBLEM_PID = /^[PB]/i

function challengePage(body: string): boolean {
  return (
    body.includes('challenge-platform') ||
    body.includes('aliyun_waf_') ||
    body.includes('__shield') ||
    /<title>\s*Just a moment/i.test(body)
  )
}

export function parseLuoguJsonResponse(
  text: string,
  status: number,
  contentType: string | null,
  redirected = false,
): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    if (/^\s*<script>\s*var\s+_\$[a-z0-9_]+\s*=/i.test(text)) {
      throw new HttpError(
        'Luogu returned a script challenge page',
        'source_unavailable',
        false,
        status,
        undefined,
        { authTarget: 'luogu', responseKind: 'script_challenge' },
      )
    }
    if (challengePage(text)) {
      throw new HttpError(
        'Luogu returned an anti-bot challenge page',
        'source_unavailable',
        false,
        status,
        undefined,
        { authTarget: 'luogu', responseKind: 'challenge' },
      )
    }
    if (/^\s*</.test(text) || contentType?.includes('text/html')) {
      const loginPage =
        /<title[^>]*>[^<]*(?:login|登录)/i.test(text) ||
        /UserUnloginException|["']needLogin["']\s*:\s*1/.test(text)
      const htmlShape = /^\s*(?:<!doctype\s+html|<html\b)/i.test(text)
        ? 'document'
        : /^\s*<script\b/i.test(text)
          ? 'script'
          : 'fragment'
      const sizeBand =
        text.length < 1_024 ? 'under_1k' : text.length < 10_240 ? '1k_to_10k' : 'over_10k'
      throw new HttpError(
        loginPage
          ? 'Luogu unexpectedly required login for a public practice page'
          : 'Luogu returned unexpected HTML',
        'source_unavailable',
        false,
        status,
        undefined,
        {
          authTarget: 'luogu',
          responseKind: loginPage ? 'login' : 'other_html',
          htmlShape,
          sizeBand,
          luoguPageMarkers: /__feConfigVersion|__luoguTagVersion|lentille-context/.test(text),
          redirected,
        },
      )
    }
    throw new HttpError('Upstream returned invalid JSON', 'schema_changed', false, status)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseUserUid(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value)
  if (typeof value === 'string' && /^\d{1,20}$/.test(value)) return value
  throw new HttpError('Luogu practice user UID is invalid', 'schema_changed', false)
}

function parseProblemId(value: unknown, index: number): string {
  if (!isRecord(value)) {
    throw new HttpError(`Luogu passed problem ${index} is not an object`, 'schema_changed', false)
  }
  const problemId = (value as LuoguPassedProblem).pid
  if (
    typeof problemId !== 'string' ||
    problemId.length === 0 ||
    problemId.length > 100 ||
    problemId.trim() !== problemId
  ) {
    throw new HttpError(`Luogu passed problem ${index} PID is invalid`, 'schema_changed', false)
  }
  return problemId
}

export function parseLuoguPracticePage(payload: unknown, accountId: string): LuoguPracticeSummary {
  if (!isRecord(payload)) {
    throw new HttpError('Luogu practice response is not an object', 'schema_changed', false)
  }

  const response = payload as LuoguPracticePageResponse
  if (!isRecord(response.data)) {
    throw new HttpError('Luogu Lentille data is missing', 'schema_changed', false)
  }
  if (response.data.errorCode === 404) {
    throw new HttpError('Luogu user was not found', 'not_found', false, 404)
  }
  if (response.template !== 'user.show') {
    throw new HttpError('Luogu user-practice template is missing', 'schema_changed', false)
  }
  if (response.data.user === null) {
    throw new HttpError('Luogu user was not found', 'not_found', false, 404)
  }
  if (!isRecord(response.data.user)) {
    throw new HttpError('Luogu practice user object is missing', 'schema_changed', false)
  }

  const returnedUid = parseUserUid(response.data.user.uid)
  if (returnedUid !== accountId) {
    throw new HttpError('Luogu returned the wrong user practice page', 'schema_changed', false)
  }

  if (response.data.privacy === true) {
    throw new HttpError(
      'Luogu practice list is hidden by user privacy settings',
      'source_unavailable',
      false,
      undefined,
      undefined,
      { authTarget: 'luogu', responseKind: 'privacy_protected' },
    )
  }
  if (response.data.privacy !== undefined && response.data.privacy !== false) {
    throw new HttpError('Luogu privacy flag is invalid', 'schema_changed', false)
  }

  const passedProblemCount = response.data.user.passedProblemCount
  if (
    typeof passedProblemCount !== 'number' ||
    !Number.isSafeInteger(passedProblemCount) ||
    passedProblemCount < 0
  ) {
    throw new HttpError('Luogu passed problem count is invalid', 'schema_changed', false)
  }

  if (!Array.isArray(response.data.passed)) {
    throw new HttpError('Luogu passed problems list is not an array', 'schema_changed', false)
  }
  if (response.data.passed.length === 0 && passedProblemCount > 0) {
    throw new HttpError(
      'Luogu passed problems list is empty despite a non-zero total',
      'schema_changed',
      false,
    )
  }

  const problemIds = new Set<string>()
  for (let index = 0; index < response.data.passed.length; index += 1) {
    const problemId = parseProblemId(response.data.passed[index], index)
    if (COUNTED_PROBLEM_PID.test(problemId)) {
      problemIds.add(problemId.toUpperCase())
      if (problemIds.size > MAX_STATE_PROBLEMS) {
        throw new HttpError('Luogu solved-problem state is too large', 'source_unavailable', false)
      }
    }
  }

  return {
    solvedCount: problemIds.size,
    problemIds: [...problemIds].sort(),
    totalPassedProblems: response.data.passed.length,
    passedProblemCount,
  }
}

function luoguPracticeUrl(accountId: string): URL {
  return new URL(`/user/${accountId}/practice`, ORIGIN)
}

function luoguSourceError(status: number): HttpError {
  const code = status === 404 ? 'not_found' : status === 429 ? 'rate_limited' : 'source_unavailable'
  return new HttpError(
    status === 404
      ? 'Luogu user was not found'
      : status === 429
        ? 'Luogu rate limit was reached'
        : 'Luogu practice page is unavailable',
    code,
    status === 429 || status >= 500,
    status,
    undefined,
    { authTarget: 'luogu' },
  )
}

export function parseFirecrawlLuoguPage(payload: unknown, accountId: string): unknown {
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data)) {
    throw new HttpError('Firecrawl scrape was not successful', 'source_unavailable', true)
  }
  const { rawHtml, metadata } = payload.data
  if (!isRecord(metadata) || !Number.isInteger(metadata.statusCode)) {
    throw new HttpError('Firecrawl page metadata is missing', 'schema_changed', false)
  }
  const status = metadata.statusCode as number
  if (status >= 400) throw luoguSourceError(status)
  if (status !== 200 || typeof rawHtml !== 'string') {
    throw new HttpError('Firecrawl practice page is missing', 'schema_changed', false)
  }

  const actualUrl = metadata.url ?? metadata.sourceURL
  let url: URL
  try {
    url = new URL(actualUrl as string)
  } catch {
    throw new HttpError('Firecrawl page URL is missing', 'schema_changed', false)
  }
  if (url.origin === ORIGIN && /^\/(?:auth|login)(?:\/|$)/.test(url.pathname)) {
    throw new HttpError(
      'Luogu unexpectedly required login for a public practice page',
      'source_unavailable',
      false,
      401,
      undefined,
      { authTarget: 'luogu', responseKind: 'login' },
    )
  }

  const expected = luoguPracticeUrl(accountId)
  if (
    url.origin !== ORIGIN ||
    url.pathname.replace(/\/+$/, '') !== expected.pathname ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    throw new HttpError('Firecrawl returned the wrong Luogu practice page', 'schema_changed', false)
  }

  const document = new DOMParser().parseFromString(rawHtml, 'text/html')
  const contexts = [...document.querySelectorAll('script[type="application/json"]')].filter(
    (element) => element.getAttribute('id') === 'lentille-context',
  )
  if (contexts.length !== 1) {
    // Keep the existing bounded login/challenge diagnostics; never persist HTML.
    parseLuoguJsonResponse(rawHtml, status, 'text/html')
    throw new HttpError('Luogu page context is missing', 'schema_changed', false)
  }

  let context: unknown
  try {
    context = JSON.parse(contexts[0].textContent)
  } catch {
    throw new HttpError('Luogu page context is invalid', 'schema_changed', false)
  }
  if (!isRecord(context)) {
    throw new HttpError('Luogu page context is invalid', 'schema_changed', false)
  }
  if (isRecord(context.data) && typeof context.data.errorCode === 'number') {
    throw luoguSourceError(context.data.errorCode)
  }

  // Discard viewer state, CSRF, introduction and unrelated profile fields.
  const summary = parseLuoguPracticePage(context, accountId)
  const passed = ((context.data as Record<string, unknown>).passed as LuoguPassedProblem[]).map(
    ({ pid }) => ({ pid }),
  )
  return {
    template: 'user.show',
    data: {
      privacy: false,
      user: {
        uid: accountId,
        passedProblemCount: summary.passedProblemCount,
      },
      passed,
    },
  }
}

export function createFirecrawlLuoguTransport(
  apiKey: string,
  apiUrl = 'https://api.firecrawl.dev',
  fetcher: (input: string, options: FetchWithRetryOptions) => Promise<unknown> = fetchJson,
): LuoguTransport {
  return {
    async fetchPracticePage(accountId, signal) {
      let payload: unknown
      try {
        payload = await fetcher(`${apiUrl.replace(/\/+$/, '')}/v2/scrape`, {
          method: 'POST',
          signal,
          timeoutMs: 70_000,
          retries: 0,
          headers: {
            accept: 'application/json',
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            url: luoguPracticeUrl(accountId).toString(),
            formats: ['rawHtml'],
            onlyMainContent: false,
            timeout: 60_000,
            maxAge: 0,
            storeInCache: false,
            proxy: 'basic',
          }),
        })
      } catch (error) {
        if (error instanceof HttpError && error.status === 429) {
          throw new HttpError(
            'Firecrawl rate limit was reached',
            'rate_limited',
            true,
            429,
            undefined,
            { authTarget: 'firecrawl' },
          )
        }
        if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
          throw new HttpError(
            'Firecrawl authentication failed',
            error.status === 401 ? 'auth_expired' : 'auth_required',
            false,
            error.status,
            undefined,
            { authTarget: 'firecrawl' },
          )
        }
        throw error
      }
      return parseFirecrawlLuoguPage(payload, accountId)
    },
  }
}

function environmentValue(name: string): string | undefined {
  try {
    return Deno.env.get(name)
  } catch {
    return undefined
  }
}

function environmentTransport(): LuoguTransport | null {
  const apiKey = environmentValue('FIRECRAWL_API_KEY')?.trim()
  if (!apiKey) return null
  return createFirecrawlLuoguTransport(
    apiKey,
    environmentValue('FIRECRAWL_API_URL')?.trim() || undefined,
  )
}

function normalizeLuoguError(error: unknown): ReturnType<typeof toAdapterHttpError> {
  if (error instanceof HttpError && error.details?.authTarget) return toAdapterHttpError(error)
  if (error instanceof HttpError && error.status === 429) {
    return {
      code: 'rate_limited',
      message: 'Luogu rate limit was reached',
      retryable: true,
      details: { httpStatus: 429 },
    }
  }
  return toAdapterHttpError(error)
}

export function createLuoguAdapter(options: LuoguAdapterOptions = {}): PlatformAdapter {
  return {
    platform: 'luogu',

    async sync(rawAccountId, context): Promise<AdapterResult> {
      const accountId = rawAccountId.trim()
      if (!/^\d{1,20}$/.test(accountId)) {
        return failure('luogu', accountId, 'invalid_account', 'Invalid Luogu UID format', false)
      }

      const transport = options.transport === undefined ? environmentTransport() : options.transport
      if (!transport) {
        return failure(
          'luogu',
          accountId,
          'not_configured',
          'Luogu Firecrawl transport is not configured',
          false,
          { requiredSecrets: ['FIRECRAWL_API_KEY'] },
        )
      }

      try {
        const fetchedAt = (options.now ?? (() => new Date()))().toISOString()
        const payload = await transport.fetchPracticePage(accountId, context?.signal)
        const summary = parseLuoguPracticePage(payload, accountId)
        const syncState: LuoguSyncState = {
          accountId,
          boundaryRecordId: null,
          boundarySubmitTime: null,
          totalRecords: null,
          problemIds: summary.problemIds,
          lastFullSyncAt: fetchedAt,
        }
        return success(
          'luogu',
          accountId,
          { currentRating: null, maxRating: null, solvedCount: summary.solvedCount },
          {
            fetchedAt,
            sourceUpdatedAt: null,
            sourceVersion: 'luogu-firecrawl-practice-pb-v7',
            syncState,
            details: {
              provider: 'firecrawl',
              statistic: 'unique data.passed[].pid',
              pidPrefixes: ['P', 'B'],
              syncMode: 'practice',
              passedProblems: summary.totalPassedProblems,
              reportedPassedCount: summary.passedProblemCount,
            },
          },
        )
      } catch (error) {
        const normalized = normalizeLuoguError(error)
        return failure(
          'luogu',
          accountId,
          normalized.code,
          normalized.message,
          normalized.retryable,
          normalized.details,
        )
      }
    },
  }
}

export const luoguAdapter = createLuoguAdapter()
