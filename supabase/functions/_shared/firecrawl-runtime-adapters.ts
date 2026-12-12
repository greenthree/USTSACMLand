import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createFirecrawlLuoguTransport,
  createLuoguAdapter,
  DEFAULT_LUOGU_PAGE_CONCURRENCY,
  isLuoguPeerAbort,
} from './adapters/luogu.ts'
import {
  createFirecrawlNowcoderProvider,
  createNowcoderAdapter,
  type NowcoderMetricsProvider,
} from './adapters/nowcoder.ts'
import {
  createFirecrawlQojProvider,
  createQojAdapter,
  logQojSessionCleanup,
  type QojSessionCleanupStatus,
  type QojMetricsProvider,
} from './adapters/qoj.ts'
import type { PlatformAdapter } from './adapters/types.ts'
import { observeFirecrawlOperation, selectFirecrawlRuntimeKey } from './firecrawl-key-pool.ts'
import { HttpError } from './http.ts'

export interface FirecrawlRuntimeAdapterDependencies {
  selectKey?: typeof selectFirecrawlRuntimeKey
  observeOperation?: typeof observeFirecrawlOperation
  operationId?: string
  syncRunId?: number
  qojServiceUsername?: string | null
  qojServicePassword?: string | null
  qojProviderFactory?: typeof createFirecrawlQojProvider
  nowcoderPrimary?: NowcoderMetricsProvider
  nowcoderProviderFactory?: typeof createFirecrawlNowcoderProvider
  luoguCookie?: string | null
  luoguCsrfToken?: string | null
  luoguPageConcurrency?: number
  luoguTransportFactory?: typeof createFirecrawlLuoguTransport
}

function missingRuntimeKey(purpose: 'qoj' | 'nowcoder' | 'luogu'): HttpError {
  return new HttpError(
    'No enabled Firecrawl API key is currently available',
    'source_unavailable',
    purpose === 'nowcoder',
  )
}

function qojRuntimeProvider(
  client: SupabaseClient,
  dependencies: FirecrawlRuntimeAdapterDependencies,
): QojMetricsProvider {
  return {
    async fetchAcceptedCount(accountId, signal) {
      const serviceUsername =
        dependencies.qojServiceUsername === undefined
          ? Deno.env.get('QOJ_SERVICE_USERNAME')?.trim()
          : dependencies.qojServiceUsername?.trim()
      const servicePassword =
        dependencies.qojServicePassword === undefined
          ? Deno.env.get('QOJ_SERVICE_PASSWORD')
          : dependencies.qojServicePassword
      if (!serviceUsername || !servicePassword) {
        throw new HttpError('QOJ service-account login is not configured', 'auth_required', false)
      }

      const key = await (dependencies.selectKey ?? selectFirecrawlRuntimeKey)(
        client,
        'qoj',
        dependencies.operationId ?? null,
      )
      if (!key) throw missingRuntimeKey('qoj')

      const provider = (dependencies.qojProviderFactory ?? createFirecrawlQojProvider)(
        key.apiKey,
        serviceUsername,
        servicePassword,
        key.apiUrl,
        undefined,
        (status: QojSessionCleanupStatus) => logQojSessionCleanup(status, dependencies.syncRunId),
      )
      return await (dependencies.observeOperation ?? observeFirecrawlOperation)(
        client,
        key,
        'qoj',
        () => provider.fetchAcceptedCount(accountId, signal),
      )
    },
  }
}

function nowcoderRuntimeProvider(
  client: SupabaseClient,
  dependencies: FirecrawlRuntimeAdapterDependencies,
): NowcoderMetricsProvider {
  return {
    async fetchMetrics(accountId, signal) {
      // createNowcoderAdapter calls this provider only after a direct request
      // has failed with one of the allowlisted WAF/availability codes. Key
      // selection therefore remains lazy and happens exactly once per fallback.
      const key = await (dependencies.selectKey ?? selectFirecrawlRuntimeKey)(client, 'nowcoder')
      if (!key) throw missingRuntimeKey('nowcoder')
      const provider = (dependencies.nowcoderProviderFactory ?? createFirecrawlNowcoderProvider)(
        key.apiKey,
        key.apiUrl,
      )
      return await (dependencies.observeOperation ?? observeFirecrawlOperation)(
        client,
        key,
        'nowcoder',
        () => provider.fetchMetrics(accountId, signal),
      )
    },
  }
}

export function createRuntimeQojAdapter(
  client: SupabaseClient,
  dependencies: FirecrawlRuntimeAdapterDependencies = {},
): PlatformAdapter {
  return createQojAdapter({ provider: qojRuntimeProvider(client, dependencies) })
}

export function createRuntimeNowcoderAdapter(
  client: SupabaseClient,
  dependencies: FirecrawlRuntimeAdapterDependencies = {},
): PlatformAdapter {
  return createNowcoderAdapter({
    ...(dependencies.nowcoderPrimary ? { primary: dependencies.nowcoderPrimary } : {}),
    fallback: nowcoderRuntimeProvider(client, dependencies),
  })
}

export function createRuntimeLuoguAdapter(
  client: SupabaseClient,
  dependencies: FirecrawlRuntimeAdapterDependencies = {},
): PlatformAdapter {
  // Every actual scrape, including a rebuilt page, has its own one-shot claim.
  // Claims are serialized so concurrent page fetches rotate distinct Keys cleanly
  // without FOR UPDATE SKIP LOCKED contention, while scrapes run in parallel.
  // A failed request stops the attempt; selecting again must never retry it.
  let requestNumber = 0
  let claimTail: Promise<void> = Promise.resolve()
  const claimKey = async (signal?: AbortSignal) => {
    const previous = claimTail
    let release!: () => void
    claimTail = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
    try {
      signal?.throwIfAborted()
      const operationId = dependencies.operationId
        ? `${dependencies.operationId}:request:${++requestNumber}`
        : null
      const key = await (dependencies.selectKey ?? selectFirecrawlRuntimeKey)(
        client,
        'luogu',
        operationId,
      )
      if (!key) throw missingRuntimeKey('luogu')
      return key
    } finally {
      release()
    }
  }

  const configuredConcurrency = Deno.env.get('LUOGU_PAGE_CONCURRENCY')?.trim()
  const pageConcurrency =
    dependencies.luoguPageConcurrency ??
    (configuredConcurrency ? Number(configuredConcurrency) : DEFAULT_LUOGU_PAGE_CONCURRENCY)

  return createLuoguAdapter({
    maxPages: Number(Deno.env.get('LUOGU_MAX_PAGES') ?? 100),
    pageConcurrency,
    pageDelayMs: pageConcurrency === 1 ? 300 : 0,
    transport: {
      async fetchRecordPage(accountId, page, signal) {
        const cookie =
          dependencies.luoguCookie === undefined
            ? Deno.env.get('LUOGU_COOKIE')?.trim()
            : dependencies.luoguCookie?.trim()
        const csrf =
          dependencies.luoguCsrfToken === undefined
            ? Deno.env.get('LUOGU_CSRF_TOKEN')?.trim()
            : dependencies.luoguCsrfToken?.trim()
        if (!cookie || !csrf) {
          throw new HttpError('Luogu authentication is not configured', 'not_configured', false)
        }
        const key = await claimKey(signal)
        const transport = (dependencies.luoguTransportFactory ?? createFirecrawlLuoguTransport)(
          key.apiKey,
          cookie,
          csrf,
          key.apiUrl,
        )
        return (dependencies.observeOperation ?? observeFirecrawlOperation)(
          client,
          key,
          'luogu',
          async () => {
            try {
              return await transport.fetchRecordPage(accountId, page, signal)
            } catch (error) {
              if (signal?.aborted && isLuoguPeerAbort(signal.reason)) {
                throw signal.reason
              }
              throw error
            }
          },
        )
      },
    },
  })
}
