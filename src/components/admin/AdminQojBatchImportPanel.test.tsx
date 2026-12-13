import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const panelMocks = vi.hoisted(() => ({
  fetchTargets: vi.fn(),
  uploadEntries: vi.fn(),
}))

vi.mock('../../lib/adminQojBatchImport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/adminQojBatchImport')>()
  return {
    ...actual,
    fetchVerifiedQojImportTargets: panelMocks.fetchTargets,
    uploadQojBatchEntries: panelMocks.uploadEntries,
  }
})

import { AdminQojBatchImportPanel } from './AdminQojBatchImportPanel'

describe('AdminQojBatchImportPanel', () => {
  beforeEach(() => {
    panelMocks.fetchTargets.mockReset().mockResolvedValue([
      {
        profileId: 'p1',
        memberName: '测试成员',
        externalId: 'alice_qoj',
        previousSolvedCount: 40,
        statUpdatedAt: '2026-12-01T00:00:00Z',
      },
    ])
    panelMocks.uploadEntries.mockReset().mockResolvedValue([
      {
        profileId: 'p1',
        externalId: 'alice_qoj',
        status: 'uploaded',
        message: '已上传更新',
      },
    ])
  })

  it('expands on demand, previews pasted QOJ JSON, and uploads via audited RPC', async () => {
    const user = userEvent.setup()
    const onImported = vi.fn().mockResolvedValue(true)

    render(<AdminQojBatchImportPanel demo={false} onImported={onImported} />)

    expect(panelMocks.fetchTargets).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /展开 QOJ 批量导入/ }))
    await screen.findByText(/已加载 1 个已验证活跃 QOJ 账号/)

    const textarea = screen.getByLabelText(/第二步：粘贴控制台输出的 JSON/)
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify({
          schema: 'usts-qoj-batch/v1',
          observedAt: '2026-12-13T06:00:00.000Z',
          results: [{ username: 'alice_qoj', solvedCount: 47 }],
        }),
      },
    })

    expect(await screen.findByText('测试成员')).toBeInTheDocument()
    expect(screen.getByText('+7')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /确认批量上传（1 条）/ }))

    await waitFor(() => {
      expect(panelMocks.uploadEntries).toHaveBeenCalledTimes(1)
      expect(onImported).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByText(/已成功批量上传 1 条 QOJ 过题数/)).toBeInTheDocument()
  })
})
