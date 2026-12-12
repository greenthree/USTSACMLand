import { deepStrictEqual, equal, match } from 'node:assert/strict'
import { HttpError } from '../http.ts'
import {
  createFirecrawlLuoguTransport,
  createLuoguAdapter,
  parseFirecrawlLuoguPage,
  parseLuoguJsonResponse,
  parseLuoguPracticePage,
  type LuoguTransport,
} from './luogu.ts'

const NOW = new Date('2026-12-12T00:00:00Z')

function practicePayload(
  pids: string[],
  options: {
    uid?: number | string
    passedProblemCount?: number | null
    privacy?: boolean
  } = {},
): unknown {
  const uid = options.uid ?? 409073
  const passedProblemCount =
    options.passedProblemCount === undefined ? pids.length : options.passedProblemCount
  return {
    template: 'user.show',
    data: {
      ...(options.privacy === undefined ? {} : { privacy: options.privacy }),
      user: { uid, passedProblemCount },
      passed: pids.map((pid) => ({ pid })),
    },
  }
}

function scrape(payload: unknown, accountId = '409073', statusCode = 200) {
  return {
    success: true,
    data: {
      metadata: {
        statusCode,
        url: `https://www.luogu.com.cn/user/${accountId}/practice`,
      },
      rawHtml: `<!doctype html><script id="lentille-context" type="application/json">${JSON.stringify(payload)}</script>`,
    },
  }
}

function adapter(transport: LuoguTransport | null) {
  return createLuoguAdapter({ transport, now: () => NOW })
}

Deno.test('Luogu practice parser deduplicates P and B problem IDs across all difficulties', () => {
  deepStrictEqual(
    parseLuoguPracticePage(
      {
        template: 'user.show',
        data: {
          user: { uid: 409073, passedProblemCount: 7 },
          passed: [
            { type: 'P', difficulty: 1, pid: 'P1001' },
            { type: 'P', difficulty: 0, pid: 'P9145' },
            { type: 'B', difficulty: 1, pid: 'B2002' },
            { type: 'B', difficulty: 5, pid: 'b3606' },
            { type: 'P', difficulty: 1, pid: 'p1001' },
            { type: 'CF', difficulty: 4, pid: 'CF1000A' },
            { type: 'AT', difficulty: 3, pid: 'AT_abc100_a' },
          ],
        },
      },
      '409073',
    ),
    {
      solvedCount: 4,
      problemIds: ['B2002', 'B3606', 'P1001', 'P9145'],
      totalPassedProblems: 7,
      passedProblemCount: 7,
    },
  )
})

Deno.test('Luogu practice parser accepts zero solved problems', () => {
  deepStrictEqual(parseLuoguPracticePage(practicePayload([]), '409073'), {
    solvedCount: 0,
    problemIds: [],
    totalPassedProblems: 0,
    passedProblemCount: 0,
  })
})

Deno.test('Luogu practice parser recognizes a missing UID', () => {
  for (const payload of [
    { template: 'error', data: { errorCode: 404 } },
    { template: 'user.show', data: { user: null, passed: [] } },
  ]) {
    try {
      parseLuoguPracticePage(payload, '409073')
      throw new Error('expected parser failure')
    } catch (error) {
      equal(error instanceof HttpError ? error.code : null, 'not_found')
      equal(error instanceof HttpError ? error.retryable : null, false)
    }
  }
})

Deno.test(
  'Luogu practice parser fails closed when user privacy protection is enabled',
  async () => {
    const result = await adapter({
      fetchPracticePage: () =>
        Promise.resolve(practicePayload([], { privacy: true, passedProblemCount: null })),
    }).sync('409073')

    equal(result.ok, false)
    if (result.ok) return
    equal(result.error.code, 'source_unavailable')
    equal(result.error.retryable, false)
    equal(result.error.details?.authTarget, 'luogu')
    equal(result.error.details?.responseKind, 'privacy_protected')
    equal('syncState' in result, false)
  },
)

Deno.test(
  'Luogu practice parser rejects an empty passed list when passedProblemCount is non-zero',
  async () => {
    const result = await adapter({
      fetchPracticePage: () => Promise.resolve(practicePayload([], { passedProblemCount: 42 })),
    }).sync('409073')

    equal(result.ok, false)
    if (result.ok) return
    equal(result.error.code, 'schema_changed')
    equal(result.error.retryable, false)
    equal('syncState' in result, false)
  },
)

Deno.test('Luogu practice parser rejects mismatched user UIDs and invalid structures', () => {
  const malformedPayloads: unknown[] = [
    null,
    {},
    { template: 'record.list', data: { records: { result: [], count: 0 } } },
    { template: 'user.show', data: {} },
    practicePayload(['P1000'], { uid: 123456 }),
    practicePayload(['P1000'], { uid: 'not-numeric' }),
    practicePayload(['P1000'], { passedProblemCount: null }),
    practicePayload(['P1000'], { passedProblemCount: -1 }),
    {
      template: 'user.show',
      data: { privacy: 'yes', user: { uid: 409073, passedProblemCount: 0 }, passed: [] },
    },
    {
      template: 'user.show',
      data: { user: { uid: 409073, passedProblemCount: 1 }, passed: {} },
    },
    {
      template: 'user.show',
      data: { user: { uid: 409073, passedProblemCount: 1 }, passed: [null] },
    },
    {
      template: 'user.show',
      data: { user: { uid: 409073, passedProblemCount: 1 }, passed: [{ pid: 1000 }] },
    },
    {
      template: 'user.show',
      data: { user: { uid: 409073, passedProblemCount: 1 }, passed: [{ pid: ' P1000 ' }] },
    },
  ]

  for (const payload of malformedPayloads) {
    try {
      parseLuoguPracticePage(payload, '409073')
      throw new Error('expected parser failure')
    } catch (error) {
      equal(error instanceof HttpError ? error.code : null, 'schema_changed')
    }
  }
})

Deno.test(
  'Luogu Firecrawl transport requests uncached public practice page without Luogu cookies',
  async () => {
    let requests = 0
    const transport = createFirecrawlLuoguTransport(
      'synthetic-key',
      undefined,
      (input, options) => {
        requests += 1
        equal(input, 'https://api.firecrawl.dev/v2/scrape')
        equal(options.retries, 0)
        equal(new Headers(options.headers).get('authorization'), 'Bearer synthetic-key')
        deepStrictEqual(JSON.parse(options.body as string), {
          url: 'https://www.luogu.com.cn/user/409073/practice',
          formats: ['rawHtml'],
          onlyMainContent: false,
          timeout: 60_000,
          maxAge: 0,
          storeInCache: false,
          proxy: 'basic',
        })
        return Promise.resolve(scrape(practicePayload(['P1000', 'B2002', 'CF100A'])))
      },
    )

    const result = await adapter(transport).sync('409073')
    equal(result.ok, true)
    if (!result.ok) return
    equal(result.metrics.solvedCount, 2)
    equal(result.sourceVersion, 'luogu-firecrawl-practice-pb-v7')
    deepStrictEqual(result.details, {
      provider: 'firecrawl',
      statistic: 'unique data.passed[].pid',
      pidPrefixes: ['P', 'B'],
      syncMode: 'practice',
      passedProblems: 3,
      reportedPassedCount: 3,
    })
    deepStrictEqual(result.syncState, {
      accountId: '409073',
      boundaryRecordId: null,
      boundarySubmitTime: null,
      totalRecords: null,
      problemIds: ['B2002', 'P1000'],
      lastFullSyncAt: NOW.toISOString(),
    })
    equal(requests, 1)
  },
)

Deno.test(
  'Luogu transport fails closed on HTML without retrying or returning a checkpoint',
  async () => {
    let requests = 0
    const transport = createFirecrawlLuoguTransport('synthetic-key', undefined, () => {
      requests += 1
      const payload = scrape({})
      payload.data.rawHtml = '<!doctype html><title>Practice</title>'
      return Promise.resolve(payload)
    })
    const result = await adapter(transport).sync('409073')
    equal(result.ok, false)
    if (result.ok) return
    equal(result.error.code, 'source_unavailable')
    equal(result.error.retryable, false)
    equal(result.error.details?.responseKind, 'other_html')
    equal(result.error.details?.authTarget, 'luogu')
    equal('syncState' in result, false)
    equal(requests, 1)
  },
)

Deno.test('Firecrawl Luogu parser strips viewer state and unrelated profile fields', () => {
  const result = parseFirecrawlLuoguPage(
    scrape({
      template: 'user.show',
      user: { privateViewer: 'synthetic-viewer' },
      csrfToken: 'synthetic-csrf',
      data: {
        user: {
          uid: 409073,
          name: 'synthetic-name',
          introduction: 'synthetic-bio',
          passedProblemCount: 1,
        },
        passed: [{ pid: 'P1000', name: 'A+B Problem', difficulty: 1, type: 'P' }],
      },
    }),
    '409073',
  )
  deepStrictEqual(result, {
    template: 'user.show',
    data: {
      privacy: false,
      user: { uid: '409073', passedProblemCount: 1 },
      passed: [{ pid: 'P1000' }],
    },
  })
  equal(JSON.stringify(result).includes('synthetic-'), false)
})

Deno.test('Firecrawl Luogu parser rejects other users, paths, queries and redirects', () => {
  for (const url of [
    'https://www.luogu.com.cn/user/1/practice',
    'https://www.luogu.com.cn/user/409073',
    'https://www.luogu.com.cn/user/409073/practice?tab=1',
    'https://www.luogu.com.cn/record/list?user=409073&page=1&status=12',
    'https://example.test/user/409073/practice',
  ]) {
    const payload = scrape(practicePayload([]))
    payload.data.metadata.url = url
    try {
      parseFirecrawlLuoguPage(payload, '409073')
      throw new Error('expected wrong-page failure')
    } catch (error) {
      equal(error instanceof HttpError ? error.code : null, 'schema_changed')
    }
  }
})

Deno.test('Firecrawl Luogu parser flags unexpected login redirects and Lentille errors', () => {
  const loginRedirect = scrape(practicePayload([]))
  loginRedirect.data.metadata.url = 'https://www.luogu.com.cn/auth/login'
  try {
    parseFirecrawlLuoguPage(loginRedirect, '409073')
    throw new Error('expected login redirect failure')
  } catch (error) {
    equal(error instanceof HttpError ? error.code : null, 'source_unavailable')
    equal(error instanceof HttpError ? error.details?.authTarget : null, 'luogu')
    equal(error instanceof HttpError ? error.details?.responseKind : null, 'login')
    equal(error instanceof HttpError ? error.retryable : null, false)
  }

  for (const [payload, expectedCode] of [
    [scrape({ template: 'error', status: 404, data: { errorCode: 404 } }), 'not_found'],
    [scrape(practicePayload([]), '409073', 404), 'not_found'],
    [scrape(practicePayload([]), '409073', 403), 'source_unavailable'],
  ] as const) {
    try {
      parseFirecrawlLuoguPage(payload, '409073')
      throw new Error('expected Luogu error')
    } catch (error) {
      equal(error instanceof HttpError ? error.code : null, expectedCode)
      equal(error instanceof HttpError ? error.details?.authTarget : null, 'luogu')
      equal(error instanceof HttpError ? error.retryable : null, false)
    }
  }
})

Deno.test('Firecrawl Luogu malformed responses never become empty successful results', () => {
  const valid = scrape(practicePayload([]))
  for (const payload of [
    null,
    { success: false },
    { success: true, data: {} },
    {
      ...valid,
      data: {
        ...valid.data,
        rawHtml: '<script id="lentille-context" type="application/json">invalid</script>',
      },
    },
    scrape({ template: 'record.list', data: { records: { result: [], count: 0 } } }),
    { ...valid, data: { ...valid.data, rawHtml: valid.data.rawHtml + valid.data.rawHtml } },
  ]) {
    try {
      parseFirecrawlLuoguPage(payload, '409073')
      throw new Error('expected invalid-response failure')
    } catch (error) {
      equal(error instanceof HttpError, true)
    }
  }
})

Deno.test(
  'Firecrawl authentication failures target Firecrawl without advancing state',
  async () => {
    for (const status of [401, 403]) {
      let requests = 0
      const transport = createFirecrawlLuoguTransport('synthetic-key', undefined, () => {
        requests += 1
        throw new HttpError('synthetic transport error', 'source_unavailable', false, status)
      })
      const result = await adapter(transport).sync('409073')
      equal(result.ok, false)
      if (result.ok) continue
      equal(result.error.details?.authTarget, 'firecrawl')
      equal(result.error.code, status === 401 ? 'auth_expired' : 'auth_required')
      equal('syncState' in result, false)
      equal(requests, 1)
    }
  },
)

Deno.test(
  'Firecrawl HTTP 429 identifies the provider without inline retry or advancing state',
  async () => {
    let requests = 0
    const transport = createFirecrawlLuoguTransport('synthetic-key', undefined, () => {
      requests += 1
      throw new HttpError('upstream body must not escape', 'rate_limited', true, 429)
    })
    const result = await adapter(transport).sync('409073')
    equal(result.ok, false)
    if (result.ok) return
    equal(result.error.code, 'rate_limited')
    equal(result.error.message, 'Firecrawl rate limit was reached')
    equal(result.error.retryable, true)
    deepStrictEqual(result.error.details, { httpStatus: 429, authTarget: 'firecrawl' })
    equal('syncState' in result, false)
    equal(requests, 1)
  },
)

Deno.test(
  'Luogu upstream rate limits retain old state without being attributed to the Key',
  async () => {
    const transport = createFirecrawlLuoguTransport('synthetic-key', undefined, () =>
      Promise.resolve(scrape(practicePayload([]), '409073', 429)),
    )
    const result = await adapter(transport).sync('409073')
    equal(result.ok, false)
    if (result.ok) return
    equal(result.error.code, 'rate_limited')
    equal(result.error.retryable, true)
    equal(result.error.details?.authTarget, 'luogu')
    equal('syncState' in result, false)
  },
)

Deno.test('Luogu adapter reports missing Firecrawl configuration as not configured', async () => {
  const result = await adapter(null).sync('409073')
  equal(result.ok, false)
  if (result.ok) return
  equal(result.error.code, 'not_configured')
  deepStrictEqual(result.error.details, {
    requiredSecrets: ['FIRECRAWL_API_KEY'],
  })
})

Deno.test('Luogu adapter rejects invalid UIDs before requesting the practice page', async () => {
  let requests = 0
  const result = await adapter({
    fetchPracticePage() {
      requests += 1
      throw new Error('should not run')
    },
  }).sync('user-name')

  equal(result.ok, false)
  if (result.ok) return
  equal(result.error.code, 'invalid_account')
  equal(requests, 0)
})

Deno.test('Luogu JSON parser classifies HTML login and challenge pages', () => {
  for (const [body, expectedCode, retryable, responseKind] of [
    ['<!doctype html><title>Login</title>', 'source_unavailable', false, 'login'],
    ['<!doctype html><title>Just a moment...</title>', 'source_unavailable', false, 'challenge'],
    [
      '<script>var _$daewqwskl=["\\x64"];</script>',
      'source_unavailable',
      false,
      'script_challenge',
    ],
    ['<!doctype html><title>Practice</title>', 'source_unavailable', false, 'other_html'],
  ] as const) {
    try {
      parseLuoguJsonResponse(body, 200, 'text/html; charset=UTF-8')
      throw new Error('expected parser failure')
    } catch (error) {
      equal(error instanceof HttpError ? error.code : null, expectedCode)
      equal(error instanceof HttpError ? error.retryable : null, retryable)
      equal(error instanceof HttpError ? error.details?.responseKind : null, responseKind)
    }
  }
})

Deno.test('Luogu JSON parser preserves non-HTML schema failures', () => {
  try {
    parseLuoguJsonResponse('not-json', 200, 'application/json')
    throw new Error('expected parser failure')
  } catch (error) {
    equal(error instanceof HttpError ? error.code : null, 'schema_changed')
    match(error instanceof Error ? error.message : '', /invalid JSON/)
  }
})

Deno.test('Luogu HTML diagnostics retain only bounded response structure', () => {
  try {
    parseLuoguJsonResponse(
      '<!doctype html><html><head><script>window.__feConfigVersion = "v"</script></head></html>',
      200,
      'text/html',
      true,
    )
    throw new Error('expected parser failure')
  } catch (error) {
    equal(error instanceof HttpError ? error.code : null, 'source_unavailable')
    deepStrictEqual(error instanceof HttpError ? error.details : null, {
      authTarget: 'luogu',
      responseKind: 'other_html',
      htmlShape: 'document',
      sizeBand: 'under_1k',
      luoguPageMarkers: true,
      redirected: true,
    })
  }
})
