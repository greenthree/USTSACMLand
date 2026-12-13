import Check from 'lucide-react/dist/esm/icons/check'
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down'
import ChevronUp from 'lucide-react/dist/esm/icons/chevron-up'
import Copy from 'lucide-react/dist/esm/icons/copy'
import RefreshCw from 'lucide-react/dist/esm/icons/refresh-cw'
import Upload from 'lucide-react/dist/esm/icons/upload'
import { useMemo, useState } from 'react'
import { mockMembers } from '../../data/mock'
import {
  buildQojBatchPreviewRows,
  buildQojBrowserCollectorSnippet,
  DEFAULT_QOJ_BATCH_NOTE,
  fetchVerifiedQojImportTargets,
  parseQojBatchImportInput,
  uploadQojBatchEntries,
  type QojBatchUploadOutcome,
  type QojImportTarget,
} from '../../lib/adminQojBatchImport'

interface AdminQojBatchImportPanelProps {
  demo: boolean
  onImported: () => Promise<boolean> | void
}

function buildDemoTargets(): QojImportTarget[] {
  return mockMembers
    .filter((member) => member.stats.qoj.externalId.trim().length > 0)
    .map((member) => ({
      profileId: member.id,
      memberName: member.name,
      externalId: member.stats.qoj.externalId.trim(),
      previousSolvedCount: member.stats.qoj.solved,
      statUpdatedAt: member.stats.qoj.updatedAt,
    }))
    .sort((a, b) => a.externalId.toLowerCase().localeCompare(b.externalId.toLowerCase()))
}

export function AdminQojBatchImportPanel({ demo, onImported }: AdminQojBatchImportPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const [loadingTargets, setLoadingTargets] = useState(false)
  const [targets, setTargets] = useState<QojImportTarget[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [copied, setCopied] = useState(false)
  const [rawInput, setRawInput] = useState('')
  const [note, setNote] = useState(DEFAULT_QOJ_BATCH_NOTE)
  const [uploading, setUploading] = useState(false)
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, QojBatchUploadOutcome>>(
    () => new Map(),
  )
  const [statusMessage, setStatusMessage] = useState('')
  const [statusKind, setStatusKind] = useState<'success' | 'error'>('success')

  async function loadTargets() {
    setLoadingTargets(true)
    setLoadError('')
    setStatusMessage('')
    setOutcomes(new Map())
    try {
      const nextTargets = demo ? buildDemoTargets() : await fetchVerifiedQojImportTargets()
      setTargets(nextTargets)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : '读取已验证 QOJ 成员失败。')
    } finally {
      setLoadingTargets(false)
    }
  }

  function toggleExpanded() {
    const next = !expanded
    setExpanded(next)
    if (next && targets === null && !loadingTargets) {
      void loadTargets()
    }
  }

  const collectorSnippet = useMemo(
    () => (targets ? buildQojBrowserCollectorSnippet(targets.map((item) => item.externalId)) : ''),
    [targets],
  )

  const parsedPreview = useMemo(() => {
    if (!targets || !rawInput.trim()) return null
    try {
      const parsed = parseQojBatchImportInput(rawInput)
      const preview = buildQojBatchPreviewRows(targets, parsed.entries)
      return {
        error: null,
        reportedErrors: parsed.reportedErrors,
        rows: preview.rows,
        unmatchedUsernames: preview.unmatchedUsernames,
      }
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : '输入格式无法解析。',
        reportedErrors: [] as string[],
        rows: [] as ReturnType<typeof buildQojBatchPreviewRows>['rows'],
        unmatchedUsernames: [] as string[],
      }
    }
  }, [rawInput, targets])

  const readyCount = useMemo(
    () => parsedPreview?.rows.filter((row) => row.status === 'ready').length ?? 0,
    [parsedPreview],
  )

  async function handleCopySnippet() {
    if (!collectorSnippet) return
    try {
      await navigator.clipboard.writeText(collectorSnippet)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setStatusKind('error')
      setStatusMessage('浏览器未授权剪贴板写入，请手动展开下方代码框复制。')
    }
  }

  async function handleUpload() {
    if (!parsedPreview || parsedPreview.error || readyCount === 0) return

    const trimmedNote = note.trim()
    if (!trimmedNote || trimmedNote.length > 500) {
      setStatusKind('error')
      setStatusMessage('请填写 1 到 500 字符的审计备注。')
      return
    }

    setUploading(true)
    setStatusMessage('')
    setOutcomes(new Map())

    try {
      if (demo) {
        const demoMap = new Map<string, QojBatchUploadOutcome>()
        for (const row of parsedPreview.rows) {
          if (row.status === 'ready') {
            demoMap.set(row.target.profileId, {
              profileId: row.target.profileId,
              externalId: row.target.externalId,
              status: 'uploaded',
              message: '演示模式已模拟上传',
            })
          }
        }
        setOutcomes(demoMap)
        setStatusKind('success')
        setStatusMessage(`演示模式：已模拟批量更新 ${demoMap.size} 条 QOJ 过题数记录。`)
        return
      }

      const results = await uploadQojBatchEntries(parsedPreview.rows, trimmedNote)
      const nextMap = new Map(results.map((item) => [item.profileId, item]))
      setOutcomes(nextMap)

      const succeeded = results.filter((item) => item.status === 'uploaded').length
      const failed = results.length - succeeded

      if (failed > 0) {
        setStatusKind('error')
        setStatusMessage(`批量上传完成：成功 ${succeeded} 条，失败 ${failed} 条，请查看明细。`)
      } else {
        setStatusKind('success')
        setStatusMessage(`已成功批量上传 ${succeeded} 条 QOJ 过题数（来源 admin-manual/v1）。`)
      }

      const refreshed = await fetchVerifiedQojImportTargets()
      setTargets(refreshed)
      await onImported()
    } catch (error) {
      setStatusKind('error')
      setStatusMessage(error instanceof Error ? error.message : 'QOJ 批量上传失败。')
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="sync-trigger-panel" aria-labelledby="qoj-batch-import-title">
      <div className="sync-section-heading">
        <div>
          <h2 id="qoj-batch-import-title">QOJ 浏览器批量导入</h2>
          <p>
            当云端同步遇 Cloudflare 拦截时，可在已登录的 QOJ
            页面运行只读统计片段，并将结果粘贴至此走 admin-manual/v1 审计通道批量更新。
          </p>
        </div>
        <button
          className="secondary-button"
          type="button"
          aria-expanded={expanded}
          onClick={toggleExpanded}
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {expanded ? '收起导入面板' : '展开 QOJ 批量导入'}
        </button>
      </div>

      {expanded ? (
        <div className="qoj-import-card">
          <div className="qoj-import-toolbar">
            <div className="qoj-import-step-meta">
              <strong>
                第一步：在已登录的 <code>https://qoj.ac</code> 标签页按 F12 控制台运行统计片段
              </strong>
              <small>
                {loadingTargets
                  ? '正在读取已验证的活跃 QOJ 成员名单…'
                  : targets
                    ? `已加载 ${targets.length} 个已验证活跃 QOJ 账号，脚本将间隔 1 秒逐个读取 Accepted problems 题数并复制 JSON。`
                    : '点击刷新名单加载已验证 QOJ 账号。'}
              </small>
            </div>
            <div className="qoj-import-actions">
              <button
                className="secondary-button"
                type="button"
                disabled={loadingTargets || uploading}
                onClick={() => void loadTargets()}
              >
                <RefreshCw className={loadingTargets ? 'is-spinning' : undefined} size={15} />
                刷新名单
              </button>
              <button
                className="primary-button"
                type="button"
                disabled={!targets || targets.length === 0 || loadingTargets}
                onClick={() => void handleCopySnippet()}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? '已复制脚本' : '复制 QOJ 统计脚本'}
              </button>
            </div>
          </div>

          {loadError ? (
            <p className="sync-health-warning" role="alert">
              {loadError}
            </p>
          ) : null}

          {targets && targets.length === 0 ? (
            <p className="sync-queue-empty">当前没有已审核且已验证的 QOJ 成员账号。</p>
          ) : null}

          {targets && targets.length > 0 ? (
            <>
              <details className="qoj-import-snippet-details">
                <summary>查看或手动复制控制台脚本（包含 {targets.length} 个 QOJ 账号）</summary>
                <pre className="qoj-import-code">
                  <code>{collectorSnippet}</code>
                </pre>
              </details>

              <div className="qoj-import-field">
                <label htmlFor="qoj-batch-json-input">
                  <strong>第二步：粘贴控制台输出的 JSON（或每行「用户名: 题数」）</strong>
                </label>
                <textarea
                  id="qoj-batch-json-input"
                  className="qoj-import-textarea"
                  rows={6}
                  value={rawInput}
                  disabled={uploading}
                  placeholder={'粘贴控制台输出的 JSON，或按行填写：\nalice: 142\nbob: 88'}
                  onChange={(event) => {
                    setRawInput(event.target.value)
                    setOutcomes(new Map())
                    setStatusMessage('')
                  }}
                />
              </div>

              <div className="qoj-import-field">
                <label htmlFor="qoj-batch-note-input">
                  <strong>审计备注（必填，写入 audit_logs）</strong>
                </label>
                <input
                  id="qoj-batch-note-input"
                  className="qoj-import-note-input"
                  type="text"
                  maxLength={500}
                  value={note}
                  disabled={uploading}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>

              {parsedPreview?.error ? (
                <p className="sync-health-warning" role="alert">
                  {parsedPreview.error}
                </p>
              ) : null}

              {parsedPreview && !parsedPreview.error ? (
                <>
                  {parsedPreview.reportedErrors.length > 0 ? (
                    <p className="sync-health-warning" role="status">
                      浏览器采集时报告 {parsedPreview.reportedErrors.length} 条异常：
                      {parsedPreview.reportedErrors.join('；')}
                    </p>
                  ) : null}

                  {parsedPreview.unmatchedUsernames.length > 0 ? (
                    <p className="sync-health-warning" role="status">
                      以下账号不在当前已验证活跃 QOJ 名单中，将被忽略：
                      {parsedPreview.unmatchedUsernames.join('、')}
                    </p>
                  ) : null}

                  <div className="compact-table-wrap admin-table-wrap">
                    <table className="compact-table sync-table" aria-label="QOJ 批量导入预览">
                      <thead>
                        <tr>
                          <th>成员</th>
                          <th>QOJ 账号</th>
                          <th>原题数</th>
                          <th>现题数</th>
                          <th>变化</th>
                          <th>状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedPreview.rows.map((row) => {
                          const outcome = outcomes.get(row.target.profileId)
                          const deltaText =
                            row.delta === null
                              ? '--'
                              : row.delta >= 0
                                ? `+${row.delta}`
                                : String(row.delta)
                          const stateLabel = outcome
                            ? outcome.message
                            : row.status === 'ready'
                              ? '待上传'
                              : '未提供'
                          return (
                            <tr key={row.target.profileId}>
                              <td data-label="成员">{row.target.memberName}</td>
                              <td data-label="QOJ 账号">
                                <code>{row.target.externalId}</code>
                              </td>
                              <td data-label="原题数">{row.target.previousSolvedCount ?? '--'}</td>
                              <td data-label="现题数">{row.nextSolvedCount ?? '--'}</td>
                              <td data-label="变化">{deltaText}</td>
                              <td data-label="状态">{stateLabel}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="qoj-import-footer">
                    <small>
                      已匹配 {readyCount}/{targets.length} 个已验证账号。写入后来源标记为{' '}
                      <code>admin-manual/v1</code>。
                    </small>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={uploading || readyCount === 0}
                      onClick={() => void handleUpload()}
                    >
                      {uploading ? (
                        <RefreshCw className="is-spinning" size={15} />
                      ) : (
                        <Upload size={15} />
                      )}
                      {uploading ? '正在批量上传…' : `确认批量上传（${readyCount} 条）`}
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {statusMessage ? (
            <p
              className={`form-${statusKind} admin-notice`}
              role={statusKind === 'error' ? 'alert' : 'status'}
            >
              {statusMessage}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
