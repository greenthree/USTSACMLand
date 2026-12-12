import type { SupabaseClient } from '@supabase/supabase-js'
import { deepStrictEqual, equal } from 'node:assert/strict'
import type { NowcoderMetricsProvider } from './adapters/nowcoder.ts'
import type { QojMetricsProvider, QojSessionCleanupReporter } from './adapters/qoj.ts'
import {
  createRuntimeLuoguAdapter,
  createRuntimeNowcoderAdapter,
  createRuntimeQojAdapter,
  type FirecrawlRuntimeAdapterDependencies,
} from './firecrawl-runtime-adapters.ts'
import { HttpError } from './http.ts'

const client = {} as SupabaseClient
const runtimeKey = {
  keyId: '00000000-0000-4000-8000-000000000301',
  apiKey: 'fc-runtime-secret',
  apiUrl: 'https://api.firecrawl.dev',
  source: 'database' as const,
}

function sharedDependencies(
  select: (purpose: 'qoj' | 'nowcoder' | 'luogu', operationId: string | null) => void,
): FirecrawlRuntimeAdapterDependencies {
  return {
    qojServiceUsername: 'service_user',
    qojServicePassword: 'service-pass-value',
    selectKey(_client, purpose, operationId) {
      select(purpose, operationId ?? null)
      return Promise.resolve(runtimeKey)
    },
    observeOperation(_client, _key, _purpose, operation) {
      return operation()
    },
  }
}

Deno.test('runtime QOJ adapter selects one Key for the complete operation', async () => {
  const selections: Array<{ purpose: string; operationId: string | null }> = []
  const provider: QojMetricsProvider = {
    fetchAcceptedCount() {
      return Promise.resolve(37)
    },
  }
  const result = await createRuntimeQojAdapter(client, {
    ...sharedDependencies((purpose, operationId) => selections.push({ purpose, operationId })),
    operationId: 'qoj:42:1:00000000-0000-4000-8000-000000000301',
    qojProviderFactory() {
      return provider
    },
  }).sync('sample_user')

  equal(result.ok, true)
  deepStrictEqual(selections, [
    {
      purpose: 'qoj',
      operationId: 'qoj:42:1:00000000-0000-4000-8000-000000000301',
    },
  ])
})

Deno.test(
  'runtime Luogu makes one public practice request per sync and observes the selected Key',
  async () => {
    const selections: string[] = []
    const observations: string[] = []
    const apiKeys: string[] = []
    const result = await createRuntimeLuoguAdapter(client, {
      selectKey(_client, purpose, operationId) {
        selections.push(`${purpose}:${operationId}`)
        return Promise.resolve(runtimeKey)
      },
      operationId: 'luogu:42:1:301',
      luoguTransportFactory(apiKey) {
        apiKeys.push(apiKey)
        return {
          fetchPracticePage(accountId) {
            equal(accountId, '409073')
            return Promise.resolve({
              template: 'user.show',
              data: {
                privacy: false,
                user: { uid: 409073, passedProblemCount: 3 },
                passed: [{ pid: 'P1001' }, { pid: 'B2002' }, { pid: 'CF100A' }],
              },
            })
          },
        }
      },
      observeOperation(_client, key, purpose, operation) {
        equal(purpose, 'luogu')
        observations.push(key.keyId!)
        return operation()
      },
    }).sync('409073')
    equal(result.ok, true)
    if (!result.ok) return
    equal(result.metrics.solvedCount, 2)
    deepStrictEqual(selections, ['luogu:luogu:42:1:301'])
    deepStrictEqual(apiKeys, [runtimeKey.apiKey])
    deepStrictEqual(observations, [runtimeKey.keyId])
  },
)

Deno.test('runtime Luogu stops on failure without selecting a replacement Key', async () => {
  let selections = 0
  let requests = 0
  const result = await createRuntimeLuoguAdapter(client, {
    ...sharedDependencies(() => selections++),
    operationId: 'luogu:43:1:301',
    luoguTransportFactory() {
      return {
        fetchPracticePage() {
          requests++
          throw new HttpError('limited', 'rate_limited', true, 429)
        },
      }
    },
  }).sync('409073')
  equal(result.ok, false)
  equal(selections, 1)
  equal(requests, 1)
  equal('syncState' in result, false)
})

Deno.test('runtime Luogu rejects an invalid UID before Key selection', async () => {
  let selections = 0
  const result = await createRuntimeLuoguAdapter(client, {
    ...sharedDependencies(() => selections++),
  }).sync('invalid-uid')
  equal(result.ok, false)
  equal(selections, 0)
})

Deno.test('runtime Luogu configured pool exhaustion does not use the environment Key', async () => {
  let factories = 0
  const result = await createRuntimeLuoguAdapter(client, {
    ...sharedDependencies(() => {}),
    selectKey: () => Promise.resolve(null),
    luoguTransportFactory() {
      factories++
      throw new Error('must not run')
    },
  }).sync('409073')
  equal(result.ok, false)
  equal(factories, 0)
})

Deno.test('runtime QOJ adapter never selects a replacement Key after failure', async () => {
  const selections: Array<{ purpose: string; operationId: string | null }> = []
  const provider: QojMetricsProvider = {
    fetchAcceptedCount() {
      return Promise.reject(new HttpError('limited', 'rate_limited', true, 429))
    },
  }
  const result = await createRuntimeQojAdapter(client, {
    ...sharedDependencies((purpose, operationId) => selections.push({ purpose, operationId })),
    operationId: 'qoj:43:1:00000000-0000-4000-8000-000000000301',
    qojProviderFactory() {
      return provider
    },
  }).sync('sample_user')

  equal(result.ok, false)
  deepStrictEqual(selections, [
    {
      purpose: 'qoj',
      operationId: 'qoj:43:1:00000000-0000-4000-8000-000000000301',
    },
  ])
  if (result.ok) throw new Error('Expected QOJ synchronization failure')
  equal(result.error.code, 'rate_limited')
})

Deno.test('runtime QOJ cleanup logs use the internal sync run id', async () => {
  let cleanupReporter: QojSessionCleanupReporter | undefined
  const provider: QojMetricsProvider = {
    fetchAcceptedCount() {
      return Promise.resolve(37)
    },
  }
  const result = await createRuntimeQojAdapter(client, {
    ...sharedDependencies(() => {}),
    syncRunId: 601,
    qojProviderFactory(_apiKey, _username, _password, _apiUrl, _fetcher, reporter) {
      cleanupReporter = reporter
      return provider
    },
  }).sync('sample_user')

  equal(result.ok, true)
  if (!cleanupReporter) throw new Error('Expected a QOJ cleanup reporter')
  const originalInfo = console.info
  const infoLogs: string[] = []
  console.info = (...values: unknown[]) => infoLogs.push(values.map(String).join(' '))
  try {
    cleanupReporter('succeeded')
  } finally {
    console.info = originalInfo
  }
  deepStrictEqual(infoLogs, [
    JSON.stringify({ event: 'qoj_firecrawl_session_cleanup_succeeded', syncRunId: 601 }),
  ])
})

Deno.test('missing QOJ service credentials fail before a Key is selected', async () => {
  let selections = 0
  const result = await createRuntimeQojAdapter(client, {
    ...sharedDependencies(() => {
      selections += 1
    }),
    qojServiceUsername: null,
    qojServicePassword: null,
  }).sync('sample_user')

  equal(result.ok, false)
  equal(selections, 0)
  if (result.ok) throw new Error('Expected QOJ configuration failure')
  equal(result.error.code, 'auth_required')
})

Deno.test('runtime Nowcoder adapter selects no Key on direct success', async () => {
  let selections = 0
  const primary: NowcoderMetricsProvider = {
    fetchMetrics() {
      return Promise.resolve({
        currentRating: 1490,
        maxRating: 1600,
        solvedCount: 263,
        ratedContestCount: 3,
        lastRatedAt: null,
        sourceVersion: 'nowcoder-direct-test',
        provider: 'direct',
      })
    },
  }
  const result = await createRuntimeNowcoderAdapter(client, {
    ...sharedDependencies(() => {
      selections += 1
    }),
    nowcoderPrimary: primary,
  }).sync('123456789')

  equal(result.ok, true)
  equal(selections, 0)
})

Deno.test('runtime Nowcoder WAF fallback lazily selects exactly one Key', async () => {
  const selections: Array<{ purpose: string; operationId: string | null }> = []
  const primary: NowcoderMetricsProvider = {
    fetchMetrics() {
      return Promise.reject(new HttpError('WAF', 'source_unavailable', true))
    },
  }
  const fallback: NowcoderMetricsProvider = {
    fetchMetrics() {
      return Promise.resolve({
        currentRating: 1490,
        maxRating: 1600,
        solvedCount: 263,
        ratedContestCount: 3,
        lastRatedAt: null,
        sourceVersion: 'nowcoder-firecrawl-test',
        provider: 'firecrawl',
      })
    },
  }
  const result = await createRuntimeNowcoderAdapter(client, {
    ...sharedDependencies((purpose, operationId) => selections.push({ purpose, operationId })),
    nowcoderPrimary: primary,
    nowcoderProviderFactory() {
      return fallback
    },
  }).sync('123456789')

  equal(result.ok, true)
  deepStrictEqual(selections, [{ purpose: 'nowcoder', operationId: null }])
})
