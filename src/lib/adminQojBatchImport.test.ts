import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetchMembers: vi.fn(),
  fetchAccounts: vi.fn(),
  fetchDetail: vi.fn(),
  setManualStats: vi.fn(),
}))

vi.mock('./adminMembers', () => ({
  fetchAdminMembers: mocks.fetchMembers,
}))

vi.mock('./adminPlatformAccounts', () => ({
  fetchAdminPlatformAccounts: mocks.fetchAccounts,
}))

vi.mock('./adminMemberDetail', () => ({
  fetchAdminMemberDetail: mocks.fetchDetail,
  setAdminManualPlatformStats: mocks.setManualStats,
}))

import {
  buildQojBatchPreviewRows,
  buildQojBrowserCollectorSnippet,
  fetchVerifiedQojImportTargets,
  parseQojBatchImportInput,
  uploadQojBatchEntries,
  type QojImportTarget,
} from './adminQojBatchImport'

describe('adminQojBatchImport', () => {
  it('builds a sanitized same-origin QOJ browser collector snippet', () => {
    const snippet = buildQojBrowserCollectorSnippet(['Alice_01', 'bad user!', 'bob.2'], 1200)
    expect(snippet).toContain("location.origin !== 'https://qoj.ac'")
    expect(snippet).toContain('["Alice_01","bob.2"]')
    expect(snippet).not.toContain('bad user!')
    expect(snippet).toContain('delayMs = 1200')
    expect(snippet).toContain('usts-qoj-batch/v1')
  })

  it('parses structured JSON, plain map JSON, array JSON, and line formats', () => {
    const nowIso = '2026-12-13T06:00:00.000Z'

    const v1 = parseQojBatchImportInput(
      JSON.stringify({
        schema: 'usts-qoj-batch/v1',
        observedAt: '2026-12-13T05:59:00.000Z',
        results: [
          { username: 'alice', solvedCount: 150, observedAt: '2026-12-13T05:58:00.000Z' },
          { username: 'bob', solvedCount: 92 },
        ],
        errors: ['charlie: HTTP 404'],
      }),
      nowIso,
    )
    expect(v1.entries).toEqual([
      { username: 'alice', solvedCount: 150, observedAt: '2026-12-13T05:58:00.000Z' },
      { username: 'bob', solvedCount: 92, observedAt: '2026-12-13T05:59:00.000Z' },
    ])
    expect(v1.reportedErrors).toEqual(['charlie: HTTP 404'])

    const mapParsed = parseQojBatchImportInput('{"alice": 151, "bob": "93"}', nowIso)
    expect(mapParsed.entries.map((item) => [item.username, item.solvedCount])).toEqual([
      ['alice', 151],
      ['bob', 93],
    ])

    const lineParsed = parseQojBatchImportInput(
      'alice: 160\nbob 95\n# comment\ncharlie, 12',
      nowIso,
    )
    expect(lineParsed.entries.map((item) => [item.username, item.solvedCount])).toEqual([
      ['alice', 160],
      ['bob', 95],
      ['charlie', 12],
    ])

    expect(() => parseQojBatchImportInput('')).toThrow(/粘贴/)
    expect(() => parseQojBatchImportInput('{broken')).toThrow(/JSON/)
    expect(() => parseQojBatchImportInput('alice: 10\nALICE: 20')).toThrow(/冲突/)
    expect(() => parseQojBatchImportInput('alice: -5')).toThrow(/无法解析/)
  })

  it('builds case-insensitive diff preview rows and flags unmatched usernames', () => {
    const targets: QojImportTarget[] = [
      {
        profileId: 'p1',
        memberName: '成员甲',
        externalId: 'Alice',
        previousSolvedCount: 100,
        statUpdatedAt: '2026-12-01T00:00:00Z',
      },
      {
        profileId: 'p2',
        memberName: '成员乙',
        externalId: 'Bob',
        previousSolvedCount: null,
        statUpdatedAt: null,
      },
    ]

    const preview = buildQojBatchPreviewRows(targets, [
      { username: 'alice', solvedCount: 112, observedAt: '2026-12-13T06:00:00.000Z' },
      { username: 'stranger', solvedCount: 5, observedAt: '2026-12-13T06:00:00.000Z' },
    ])

    expect(preview.rows).toEqual([
      {
        target: targets[0],
        nextSolvedCount: 112,
        delta: 12,
        observedAt: '2026-12-13T06:00:00.000Z',
        status: 'ready',
      },
      {
        target: targets[1],
        nextSolvedCount: null,
        delta: null,
        observedAt: null,
        status: 'missing',
      },
    ])
    expect(preview.unmatchedUsernames).toEqual(['stranger'])
  })

  it('fetches verified active QOJ targets and uploads via admin manual stats RPC', async () => {
    mocks.fetchMembers.mockResolvedValueOnce([
      { id: 'p1', name: '成员甲', role: 'member', status: 'active' },
      { id: 'p2', name: '停用成员', role: 'member', status: 'suspended' },
      { id: 'p3', name: '管理员', role: 'admin', status: 'active' },
    ])
    mocks.fetchAccounts.mockResolvedValueOnce([
      {
        id: 1,
        profileId: 'p1',
        memberName: '成员甲',
        platform: 'qoj',
        status: 'verified',
        externalId: 'Alice',
      },
      {
        id: 2,
        profileId: 'p2',
        memberName: '停用成员',
        platform: 'qoj',
        status: 'verified',
        externalId: 'Suspended',
      },
      {
        id: 3,
        profileId: 'p3',
        memberName: '管理员',
        platform: 'qoj',
        status: 'verified',
        externalId: 'AdminQoj',
      },
      {
        id: 4,
        profileId: 'p1',
        memberName: '成员甲',
        platform: 'luogu',
        status: 'verified',
        externalId: '12345',
      },
    ])
    mocks.fetchDetail.mockResolvedValueOnce({
      id: 'p1',
      platforms: [{ platform: 'qoj', solvedCount: 80, statUpdatedAt: '2026-12-01T00:00:00Z' }],
    })

    const targets = await fetchVerifiedQojImportTargets()
    expect(targets).toEqual([
      {
        profileId: 'p1',
        memberName: '成员甲',
        externalId: 'Alice',
        previousSolvedCount: 80,
        statUpdatedAt: '2026-12-01T00:00:00Z',
      },
    ])

    mocks.setManualStats.mockResolvedValueOnce({
      statUpdatedAt: '2026-12-13T06:01:00Z',
      syncRunId: 1,
    })
    const preview = buildQojBatchPreviewRows(targets, [
      { username: 'Alice', solvedCount: 85, observedAt: '2026-12-13T06:00:00.000Z' },
    ])
    const outcomes = await uploadQojBatchEntries(preview.rows, '本地浏览器核对')
    expect(outcomes).toEqual([
      {
        profileId: 'p1',
        externalId: 'Alice',
        status: 'uploaded',
        message: '已上传更新',
      },
    ])
    expect(mocks.setManualStats).toHaveBeenCalledWith(
      'p1',
      'qoj',
      {
        currentRating: null,
        maxRating: null,
        solvedCount: 85,
        sourceObservedAt: '2026-12-13T06:00:00.000Z',
        note: '本地浏览器核对',
      },
      '2026-12-01T00:00:00Z',
    )
  })
})
