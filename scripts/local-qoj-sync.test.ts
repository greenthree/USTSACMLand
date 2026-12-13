import { describe, expect, it } from 'vitest'
import {
  buildManualStatsRpcPayload,
  evaluateQojProfileSnapshot,
  extractQojProfileDetail,
  formatDiffSummary,
  normalizeProxyUrl,
  parseAcceptedCountFromHeadings,
  parseCliArgs,
  parseDotEnv,
  parseSupabaseStoredSession,
  parseWindowsRegistryProxy,
  selectVerifiedQojTargets,
  supabaseStorageKeyFromUrl,
} from './local-qoj-sync.mjs'

describe('local-qoj-sync', () => {
  it('parses CLI options with safe defaults and validates bounds', () => {
    const defaults = parseCliArgs([])
    expect(defaults.apply).toBe(false)
    expect(defaults.includeSuspended).toBe(false)
    expect(defaults.only).toBeNull()
    expect(defaults.delayMs).toBe(1500)
    expect(defaults.loginTimeoutSec).toBe(300)
    expect(defaults.siteUrl).toBe('https://ustsacm.fun')
    expect(defaults.proxy).toBeNull()
    expect(defaults.noProxy).toBe(false)

    const applied = parseCliArgs([
      '--apply',
      '--include-suspended',
      '--only',
      'Alice_01, bob.2',
      '--note',
      'Weekly local check',
      '--delay-ms',
      '2000',
      '--login-timeout-sec',
      '180',
      '--channel',
      'msedge',
      '--site-url',
      'https://ustsacm.fun/',
      '--proxy',
      '127.0.0.1:7890',
    ])
    expect(applied.apply).toBe(true)
    expect(applied.includeSuspended).toBe(true)
    expect(applied.only).toEqual(['Alice_01', 'bob.2'])
    expect(applied.note).toBe('Weekly local check')
    expect(applied.delayMs).toBe(2000)
    expect(applied.loginTimeoutSec).toBe(180)
    expect(applied.channel).toBe('msedge')
    expect(applied.siteUrl).toBe('https://ustsacm.fun')
    expect(applied.proxy).toBe('http://127.0.0.1:7890')

    expect(parseCliArgs(['--no-proxy']).noProxy).toBe(true)

    expect(() => parseCliArgs(['--delay-ms', '50'])).toThrow(/超出允许范围/)
    expect(() => parseCliArgs(['--channel', 'firefox'])).toThrow(/仅支持/)
    expect(() => parseCliArgs(['--only', 'bad user!'])).toThrow(/非法 QOJ 用户名/)
    expect(() => parseCliArgs(['--site-url', 'http://example.com'])).toThrow(/HTTPS/)
    expect(() => parseCliArgs(['--proxy', 'socks5://127.0.0.1:1080'])).toThrow(/代理地址/)
    expect(() => parseCliArgs(['--unknown'])).toThrow(/未知参数/)
  })

  it('normalizes proxy values and parses Windows Internet Settings registry output', () => {
    expect(normalizeProxyUrl('127.0.0.1:7890')).toBe('http://127.0.0.1:7890')
    expect(normalizeProxyUrl('http://127.0.0.1:7890/')).toBe('http://127.0.0.1:7890')
    expect(normalizeProxyUrl('http=127.0.0.1:7890;https=127.0.0.1:7891;socks=127.0.0.1:7892')).toBe(
      'http://127.0.0.1:7891',
    )
    expect(normalizeProxyUrl('socks=127.0.0.1:7892')).toBeNull()
    expect(normalizeProxyUrl('')).toBeNull()

    const enabledOutput = [
      'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
      '    ProxyEnable    REG_DWORD    0x1',
      '    ProxyServer    REG_SZ    127.0.0.1:7890',
    ].join('\r\n')
    expect(parseWindowsRegistryProxy(enabledOutput)).toBe('http://127.0.0.1:7890')

    const disabledOutput = [
      '    ProxyEnable    REG_DWORD    0x0',
      '    ProxyServer    REG_SZ    127.0.0.1:7890',
    ].join('\r\n')
    expect(parseWindowsRegistryProxy(disabledOutput)).toBeNull()
  })

  it('derives Supabase storage key and extracts stored browser auth session', () => {
    expect(supabaseStorageKeyFromUrl('https://qzggoqdmsvktrtnjislw.supabase.co')).toBe(
      'sb-qzggoqdmsvktrtnjislw-auth-token',
    )
    expect(
      parseSupabaseStoredSession(
        JSON.stringify({ access_token: 'tok-access', refresh_token: 'tok-refresh' }),
      ),
    ).toEqual({
      accessToken: 'tok-access',
      refreshToken: 'tok-refresh',
    })
    expect(
      parseSupabaseStoredSession(
        JSON.stringify({
          currentSession: { access_token: 'tok-a2', refresh_token: 'tok-r2' },
        }),
      ),
    ).toEqual({
      accessToken: 'tok-a2',
      refreshToken: 'tok-r2',
    })
    expect(parseSupabaseStoredSession('not-json')).toBeNull()
    expect(parseSupabaseStoredSession(JSON.stringify({ access_token: '' }))).toBeNull()
  })

  it('parses .env key-value pairs cleanly', () => {
    const env = parseDotEnv(
      [
        '# comment',
        'VITE_SUPABASE_URL="https://example.supabase.co"',
        "VITE_SUPABASE_ANON_KEY='anon-key-value'",
        'PLAIN=123',
        'INVALID-KEY=ignored',
      ].join('\n'),
    )
    expect(env).toEqual({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon-key-value',
      PLAIN: '123',
    })
  })

  it('selects only eligible verified QOJ member accounts in deterministic order', () => {
    const members = [
      { id: 'u1', role: 'member', review_status: 'approved' },
      { id: 'u2', role: 'member', review_status: 'approved' },
      { id: 'u3', role: 'member', review_status: 'suspended' },
      { id: 'u4', role: 'admin', review_status: 'approved' },
    ]
    const accounts = [
      { id: 1, profile_id: 'u2', platform: 'qoj', status: 'verified', external_id: 'Zeta' },
      { id: 2, profile_id: 'u1', platform: 'qoj', status: 'verified', external_id: 'alpha_1' },
      { id: 3, profile_id: 'u1', platform: 'luogu', status: 'verified', external_id: '12345' },
      { id: 4, profile_id: 'u3', platform: 'qoj', status: 'verified', external_id: 'suspended_u' },
      { id: 5, profile_id: 'u4', platform: 'qoj', status: 'verified', external_id: 'admin_u' },
      { id: 6, profile_id: 'u2', platform: 'qoj', status: 'pending', external_id: 'pending_u' },
    ]

    expect(selectVerifiedQojTargets(members, accounts)).toEqual([
      { profileId: 'u1', externalId: 'alpha_1', accountId: 2, reviewStatus: 'approved' },
      { profileId: 'u2', externalId: 'Zeta', accountId: 1, reviewStatus: 'approved' },
    ])

    expect(
      selectVerifiedQojTargets(members, accounts, { includeSuspended: true }).map(
        (item) => item.externalId,
      ),
    ).toEqual(['alpha_1', 'suspended_u', 'Zeta'])

    expect(
      selectVerifiedQojTargets(members, accounts, { only: ['zeta'] }).map(
        (item) => item.externalId,
      ),
    ).toEqual(['Zeta'])
  })

  it('extracts QOJ detail row and parses accepted problem counts identically to the adapter', () => {
    expect(
      extractQojProfileDetail([
        { platform: 'codeforces', solved_count: 500, stat_updated_at: '2026-12-01T00:00:00Z' },
        {
          platform: 'qoj',
          solved_count: 142,
          stat_updated_at: '2026-12-10T01:02:03Z',
          stat_status: 'stale',
          source_version: 'qoj-firecrawl-interact-v2',
          last_success_at: '2026-10-27T00:00:00Z',
        },
      ]),
    ).toEqual({
      solvedCount: 142,
      statUpdatedAt: '2026-12-10T01:02:03Z',
      statStatus: 'stale',
      sourceVersion: 'qoj-firecrawl-interact-v2',
      lastSuccessAt: '2026-10-27T00:00:00Z',
    })

    expect(extractQojProfileDetail([])).toEqual({
      solvedCount: null,
      statUpdatedAt: null,
      statStatus: 'missing',
      sourceVersion: null,
      lastSuccessAt: null,
    })

    expect(parseAcceptedCountFromHeadings(['Profile', 'Accepted problems: 1,234 problems'])).toBe(
      1234,
    )
    expect(parseAcceptedCountFromHeadings(['Accepted problems：1 problem'])).toBe(1)
    expect(parseAcceptedCountFromHeadings(['Accepted problems: 0 problems'])).toBe(0)
    expect(parseAcceptedCountFromHeadings(['No matching heading'])).toBeNull()
  })

  it('evaluates profile DOM snapshots for success and failure states', () => {
    expect(
      evaluateQojProfileSnapshot(
        {
          pathname: '/user/profile/Alice',
          profileUsername: 'Alice',
          isLogin: false,
          hasLogout: true,
          notFound: false,
          challenge: false,
          rateLimited: false,
          responseStatus: 200,
          acceptedCount: 88,
        },
        'alice',
      ),
    ).toEqual({ ok: true, acceptedCount: 88 })

    expect(
      evaluateQojProfileSnapshot({ challenge: true, hasLogout: true, isLogin: false }, 'alice')
        .reason,
    ).toBe('challenge')

    expect(
      evaluateQojProfileSnapshot({ challenge: false, hasLogout: false, isLogin: true }, 'alice')
        .reason,
    ).toBe('auth_expired')

    expect(
      evaluateQojProfileSnapshot(
        {
          challenge: false,
          hasLogout: true,
          isLogin: false,
          notFound: false,
          rateLimited: false,
          responseStatus: 429,
          profileUsername: 'alice',
          acceptedCount: null,
        },
        'alice',
      ).reason,
    ).toBe('rate_limited')

    expect(
      evaluateQojProfileSnapshot(
        {
          challenge: false,
          hasLogout: true,
          isLogin: false,
          notFound: false,
          rateLimited: false,
          responseStatus: 200,
          profileUsername: 'bob',
          acceptedCount: 10,
        },
        'alice',
      ).reason,
    ).toBe('profile_mismatch')
  })

  it('builds validated admin_set_manual_platform_stats RPC payload and formats diff table', () => {
    const payload = buildManualStatsRpcPayload(
      { profileId: '11111111-1111-1111-1111-111111111111', statUpdatedAt: '2026-12-10T00:00:00Z' },
      205,
      '2026-12-13T03:45:00Z',
      'Local check',
    )
    expect(payload).toEqual({
      target_profile_id: '11111111-1111-1111-1111-111111111111',
      target_platform: 'qoj',
      manual_current_rating: null,
      manual_max_rating: null,
      manual_solved_count: 205,
      manual_source_observed_at: '2026-12-13T03:45:00Z',
      manual_note: 'Local check',
      expected_stat_updated_at: '2026-12-10T00:00:00Z',
    })

    expect(() =>
      buildManualStatsRpcPayload(
        { profileId: '11111111-1111-1111-1111-111111111111', statUpdatedAt: null },
        -1,
        '2026-12-13T03:45:00Z',
        'Local check',
      ),
    ).toThrow(/非法 QOJ 过题数/)

    const summary = formatDiffSummary([
      {
        externalId: 'alice',
        previousSolvedCount: 100,
        observedCount: 108,
        ok: true,
        uploadStatus: '已上传更新',
      },
      {
        externalId: 'bob',
        previousSolvedCount: null,
        observedCount: null,
        ok: false,
        message: '404',
      },
    ])
    expect(summary).toContain('alice')
    expect(summary).toContain('+8')
    expect(summary).toContain('已上传更新')
    expect(summary).toContain('跳过 (404)')
  })
})
