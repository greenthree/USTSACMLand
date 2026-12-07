import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { FreshmanContestPage } from './FreshmanContestPage'
import {
  completedSchoolRollboardTeams,
  schoolRollboardTeams,
} from './freshman-contest/freshmanContestData'

describe('FreshmanContestPage', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps rolling scoreboard submissions and penalties consistent with a three-hour contest', () => {
    for (const entries of [schoolRollboardTeams, completedSchoolRollboardTeams()]) {
      for (const entry of entries) {
        const accepted = entry.problems.filter((problem) => problem.state === 'ac')
        expect(entry.solved).toBe(accepted.length)
        expect(entry.penalty).toBe(
          accepted.reduce(
            (sum, problem) => sum + problem.submissionTime! + (problem.attempts! - 1) * 20,
            0,
          ),
        )
        for (const problem of entry.problems) {
          if (problem.state === 'empty') continue
          expect(problem.submissionTime).toBeGreaterThanOrEqual(0)
          expect(problem.submissionTime).toBeLessThanOrEqual(180)
          if (problem.state === 'pending')
            expect(problem.submissionTime).toBeGreaterThanOrEqual(120)
        }
      }
    }
  })

  it('lists the completed school contest, ladder qualifier, and offline ACM practice contest', () => {
    render(
      <MemoryRouter initialEntries={['/contests/campus']}>
        <FreshmanContestPage />
      </MemoryRouter>,
    )
    const tabs = within(screen.getByRole('tablist', { name: '选择校内赛事' })).getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]).toHaveTextContent('校赛')
    expect(tabs[0]).toHaveTextContent('已结束')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveTextContent('天梯赛选拔赛')
    expect(tabs[1]).toHaveTextContent('3 月')
    expect(tabs[2]).toHaveTextContent('练习赛')
    expect(tabs[2]).toHaveTextContent('不定期')

    expect(screen.getByRole('heading', { name: '校赛', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('校赛赛制概览')).toHaveTextContent('单人赛')
    expect(screen.getByLabelText('校赛赛制概览')).toHaveTextContent('已结束')
    expect(screen.getByRole('heading', { name: '做好个人准备，再进入赛场' })).toBeInTheDocument()
    expect(screen.getByText('个人报名')).toBeInTheDocument()
    expect(screen.getByText('独立设备')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('新生赛')
  })

  it('reveals the lowest pending team from left to right and reranks it after an AC', () => {
    vi.useFakeTimers()
    const { container } = render(
      <MemoryRouter initialEntries={['/contests/campus']}>
        <FreshmanContestPage />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('tab', { name: /校赛/ }))

    const boundaryRow = container.querySelector<HTMLElement>('[data-rollboard-team="boundary"]')
    const boundaryProblemG = boundaryRow?.querySelector<HTMLElement>('[data-rollboard-problem="G"]')
    const boundaryProblemK = boundaryRow?.querySelector<HTMLElement>('[data-rollboard-problem="K"]')
    const boundaryRank = boundaryRow?.querySelector<HTMLElement>('.school-rollboard-rank')
    const boundarySolved = boundaryRow?.querySelector<HTMLElement>('.school-rollboard-solved')
    const oneShotRow = container.querySelector<HTMLElement>('[data-rollboard-team="one-shot"]')
    const oneShotProblemG = oneShotRow?.querySelector<HTMLElement>('[data-rollboard-problem="G"]')
    const rollboardRows = Array.from(
      container.querySelectorAll<HTMLElement>('[data-rollboard-team]'),
    )
    const pendingProblems = Array.from(
      container.querySelectorAll<HTMLElement>('.school-rollboard-problem.is-pending'),
    )

    expect(
      pendingProblems.every((problem) => /^[1-9]\d*\/\d+$/.test(problem.textContent ?? '')),
    ).toBe(true)

    for (const problemLabel of ['B', 'D', 'F', 'H', 'I', 'L']) {
      expect(
        rollboardRows.every((row) =>
          row
            .querySelector(`[data-rollboard-problem="${problemLabel}"]`)
            ?.classList.contains('is-ac'),
        ),
      ).toBe(true)
    }

    for (const problemLabel of ['E', 'J']) {
      expect(
        rollboardRows.every((row) =>
          row
            .querySelector(`[data-rollboard-problem="${problemLabel}"]`)
            ?.classList.contains('is-empty'),
        ),
      ).toBe(true)
    }

    expect(boundaryRow).toHaveClass('is-current')
    expect(boundaryRank).toHaveTextContent('05')
    expect(boundarySolved).toHaveTextContent('08')
    expect(boundaryProblemG).toHaveTextContent('2/144')
    expect(boundaryProblemG).toHaveClass('is-active')

    act(() => {
      vi.advanceTimersByTime(1350)
    })

    expect(boundaryProblemG).toHaveTextContent('2/144')
    expect(boundaryProblemG).toHaveClass('is-wa')
    expect(boundaryProblemG).toHaveAttribute('title', expect.stringContaining('最后一次提交'))
    expect(boundaryRow).toHaveClass('is-current')
    expect(boundaryRank).toHaveTextContent('05')
    expect(boundarySolved).toHaveTextContent('08')
    expect(screen.getByRole('region', { name: '滚榜动画演示' })).toHaveTextContent(
      'CURRENT / 航电同学 / K',
    )

    act(() => {
      vi.advanceTimersByTime(1350)
    })

    expect(boundaryProblemK).toHaveTextContent('3/150')
    expect(boundaryProblemK).toHaveClass('is-ac')
    expect(boundaryProblemK).toHaveAttribute('title', expect.stringContaining('首次 AC'))
    expect(boundaryRow).toHaveClass('is-current')
    expect(boundaryRow).toHaveClass('is-rising')
    expect(oneShotRow).not.toHaveClass('is-current')
    expect(oneShotProblemG).not.toHaveClass('is-active')
    expect(boundaryRank).toHaveTextContent('04')
    expect(boundarySolved).toHaveTextContent('09')
    expect(screen.getByRole('region', { name: '滚榜动画演示' })).toHaveTextContent(
      'RISING / 航电同学 / K',
    )

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(boundaryRow).toHaveClass('is-current')
    expect(boundaryRow).toHaveClass('is-rising')
    expect(oneShotRow).not.toHaveClass('is-current')

    act(() => {
      vi.advanceTimersByTime(100)
    })

    expect(boundaryRow).not.toHaveClass('is-current')
    expect(boundaryRow).not.toHaveClass('is-rising')
    expect(oneShotRow).toHaveClass('is-current')
    expect(oneShotProblemG).toHaveClass('is-active')
    expect(screen.getByRole('region', { name: '滚榜动画演示' })).toHaveTextContent(
      'CURRENT / 一路向南 / G',
    )

    for (let timerIndex = 0; timerIndex < 7; timerIndex += 1) {
      act(() => {
        vi.advanceTimersToNextTimer()
      })
    }

    const finalRanking = rollboardRows
      .map((row) => ({
        rank: Number(row.querySelector('.school-rollboard-rank')?.textContent),
        team: row.querySelector('strong')?.textContent,
      }))
      .sort((left, right) => left.rank - right.rank)
      .map((entry) => entry.team)

    expect(finalRanking).toEqual(['CF皇帝', '零基础选手', '春日影', '一路向南', '航电同学'])
    expect(screen.getByRole('region', { name: '滚榜动画演示' })).toHaveTextContent(
      'FINAL / COMPLETE',
    )
  })

  it('shows traditional ACM rules and interactive rollboard for the completed school contest', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/contests/campus']}>
        <FreshmanContestPage />
      </MemoryRouter>,
    )

    const schoolContestTab = screen.getByRole('tab', { name: /校赛/ })
    expect(schoolContestTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: '校赛', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('校赛赛制概览')).toHaveTextContent('03:00:00')
    expect(screen.getByText('02:00')).toBeInTheDocument()
    expect(screen.getByText('03:00')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '一人一台电脑，独立完成每一次判断' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('传统 ACM 罚时公式')).toHaveTextContent('错误提交数 × 20 分钟')

    const rollboard = screen.getByRole('region', { name: '滚榜动画演示' })
    expect(rollboard).toHaveTextContent('从最后一位待揭晓选手开始')
    expect(rollboard).toHaveTextContent('CURRENT / 航电同学 / G')

    await user.click(screen.getByRole('button', { name: '暂停滚榜动画' }))
    expect(rollboard).toHaveClass('is-paused')
    expect(screen.getByRole('button', { name: '继续滚榜动画' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '往届题目入口' })).toHaveAttribute(
      'href',
      'https://usts.fun/training/21',
    )
  })

  it('switches to the ladder qualifier contest with three-tier scoring rules', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/contests/campus']}>
        <FreshmanContestPage />
      </MemoryRouter>,
    )

    const ladderTab = screen.getByRole('tab', { name: /天梯赛选拔赛/ })
    await user.click(ladderTab)

    expect(ladderTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: '天梯赛选拔赛', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('天梯赛选拔赛赛制概览')).toHaveTextContent('03:00:00')
    expect(screen.getByLabelText('天梯赛选拔赛赛制概览')).toHaveTextContent('个人选拔赛')
    expect(screen.getByLabelText('天梯赛选拔赛赛制概览')).toHaveTextContent('赛后队伍编排')
    expect(screen.getByLabelText('天梯赛三级赛题结构')).toHaveTextContent('8 题 / 100 分')
    expect(screen.getByLabelText('天梯赛三级赛题结构')).toHaveTextContent('4 题 / 100 分')
    expect(screen.getByLabelText('天梯赛三级赛题结构')).toHaveTextContent('3 题 / 90 分')
    expect(
      screen.getByRole('heading', { name: '每个测试点，都能留下有效得分' }),
    ).toBeInTheDocument()
    expect(screen.getByText('依据成绩编排天梯赛队伍')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '往届题目入口' })).toHaveAttribute(
      'href',
      'https://usts.fun/training/20',
    )
  })

  it('switches to the offline ACM practice contest supporting individual and 3-person teams', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/contests/campus?tab=practice']}>
        <FreshmanContestPage />
      </MemoryRouter>,
    )

    const practiceTab = screen.getByRole('tab', { name: /练习赛/ })
    expect(practiceTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: '练习赛', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('练习赛赛制概览')).toHaveTextContent('ACM 赛制')
    expect(screen.getByLabelText('练习赛赛制概览')).toHaveTextContent('线下单 / 三人')
    expect(screen.getByLabelText('练习赛赛制概览')).toHaveTextContent('不定期多次举办')
    expect(screen.getByLabelText('练习赛参赛形式')).toHaveTextContent('单人独立实战')
    expect(screen.getByLabelText('练习赛参赛形式')).toHaveTextContent('三人一机协作')
    expect(screen.getByLabelText('练习赛 ACM 罚时说明')).toHaveTextContent('错误提交数 × 20 分钟')

    await user.click(screen.getByRole('tab', { name: /校赛/ }))
    expect(screen.getByRole('heading', { name: '校赛', level: 1 })).toBeInTheDocument()
  })
})
