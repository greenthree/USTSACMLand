import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right'
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right'
import BookOpenCheck from 'lucide-react/dist/esm/icons/book-open-check'
import CalendarClock from 'lucide-react/dist/esm/icons/calendar-clock'
import CalendarDays from 'lucide-react/dist/esm/icons/calendar-days'
import Check from 'lucide-react/dist/esm/icons/check'
import Copy from 'lucide-react/dist/esm/icons/copy'
import MessagesSquare from 'lucide-react/dist/esm/icons/messages-square'
import Pause from 'lucide-react/dist/esm/icons/pause'
import Play from 'lucide-react/dist/esm/icons/play'
import ShieldCheck from 'lucide-react/dist/esm/icons/shield-check'
import Sparkles from 'lucide-react/dist/esm/icons/sparkles'
import Terminal from 'lucide-react/dist/esm/icons/terminal'
import Timer from 'lucide-react/dist/esm/icons/timer'
import Trophy from 'lucide-react/dist/esm/icons/trophy'
import Users from 'lucide-react/dist/esm/icons/users'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/authContextValue'
import { useMembersData } from '../data/useMembersData'
import { webChatUiEnabled } from '../features/chat/chatAvailability'
import { formatInteger } from '../lib/format'
import {
  openContestPlatforms,
  openContestPlatformUrls,
  platformLabels,
  platformMetricLabels,
} from '../lib/platforms'
import { calculateTotalSolved } from '../lib/rankings'
import { HomeCinematicStage, type StageTelemetry } from './home/HomeCinematicStage'
import {
  ccpcLogoUrl,
  homeActs,
  homeCompetitions,
  icpcLogoUrl,
  openPlatformMeta,
  problemLabels,
  qqGroupName,
  qqGroupNumber,
  statPlatforms,
} from './home/homeData'
import './home.css'

interface ToastItem {
  id: number
  tag: string
  message: string
}

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function HomePage() {
  const { user } = useAuth()
  const { members, loading, error, demo } = useMembersData()
  const totalSolvedCount = useMemo(
    () => members.reduce((total, member) => total + (calculateTotalSolved(member) ?? 0), 0),
    [members],
  )

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => detectReducedMotion())
  const [activeAct, setActiveAct] = useState(0)
  const [autoRoam, setAutoRoam] = useState(false)
  const [acCount, setAcCount] = useState(0)
  const [copiedQQ, setCopiedQQ] = useState(false)
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollTrackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HomeCinematicStage | null>(null)
  const progressFillRef = useRef<HTMLDivElement>(null)
  const hudFovRef = useRef<HTMLSpanElement>(null)
  const hudRollRef = useRef<HTMLSpanElement>(null)
  const hudDepthRef = useRef<HTMLSpanElement>(null)
  const toastCounterRef = useRef(0)
  const acCountRef = useRef(0)

  const pushToast = useCallback((tag: string, message: string) => {
    toastCounterRef.current += 1
    const id = toastCounterRef.current
    setToasts((prev) => [...prev.slice(-2), { id, tag, message }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 2200)
  }, [])

  const handleLaunchBalloon = useCallback(() => {
    acCountRef.current += 1
    const next = acCountRef.current
    const prob = problemLabels[(next - 1) % problemLabels.length]
    setAcCount(next)
    stageRef.current?.launchACBalloon(next)
    pushToast('AC +1', `Problem ${prob} Accepted`)
  }, [pushToast])

  const handleToggleRoam = useCallback(() => {
    const stage = stageRef.current
    if (!stage || reducedMotion) return
    stage.setAutoRoam(!stage.isAutoRoaming())
  }, [reducedMotion])

  const handleJumpToAct = useCallback(
    (actIndex: number) => {
      if (reducedMotion) {
        const anchor = homeActs[actIndex]?.anchorId
        if (anchor) {
          document.getElementById(anchor)?.scrollIntoView({ behavior: 'auto', block: 'start' })
        }
        setActiveAct(actIndex)
        return
      }
      stageRef.current?.jumpToAct(actIndex)
    },
    [reducedMotion],
  )

  const handleCopyQQ = useCallback(async () => {
    let copied = false
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(qqGroupNumber)
        copied = true
      }
    } catch {
      copied = false
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea')
        ta.value = qqGroupNumber
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        document.body.appendChild(ta)
        ta.select()
        copied = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        copied = false
      }
    }

    if (copied) {
      setCopiedQQ(true)
      pushToast('COPIED', `已复制 QQ 群 ${qqGroupNumber}`)
      window.setTimeout(() => setCopiedQQ(false), 2000)
    } else {
      pushToast('QQ', `群号 ${qqGroupNumber}`)
    }
  }, [pushToast])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches)
      stageRef.current?.setReducedMotion(event.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window.matchMedia !== 'function') return undefined

    let stage: HomeCinematicStage | null = null
    try {
      stage = new HomeCinematicStage(canvas, {
        reducedMotion,
        scrollTrackEl: scrollTrackRef.current,
        callbacks: {
          onActChange: (act) => setActiveAct(act),
          onRoamChange: (active) => setAutoRoam(active),
          onTelemetry: (telemetry: StageTelemetry) => {
            if (progressFillRef.current) {
              progressFillRef.current.style.width = `${(telemetry.p * 100).toFixed(2)}%`
            }
            if (hudFovRef.current) {
              hudFovRef.current.textContent = `FOV ${telemetry.fovDeg.toFixed(1)}°`
            }
            if (hudRollRef.current) {
              const sign = telemetry.rollDeg >= 0 ? '+' : ''
              hudRollRef.current.textContent = `ROLL ${sign}${telemetry.rollDeg.toFixed(1)}°`
            }
            if (hudDepthRef.current) {
              hudDepthRef.current.textContent = `DEPTH ${telemetry.depth.toFixed(1)}m`
            }
          },
        },
      })
      stageRef.current = stage
    } catch {
      stageRef.current = null
    }

    return () => {
      stage?.dispose()
      stageRef.current = null
    }
  }, [reducedMotion])

  useEffect(() => {
    if (reducedMotion) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const interactive = target?.closest('input, textarea, select, button, a, [contenteditable]')
      if (interactive) return
      if (event.code === 'Space') {
        event.preventDefault()
        handleToggleRoam()
      } else if (event.key === 'b' || event.key === 'B') {
        handleLaunchBalloon()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleLaunchBalloon, handleToggleRoam, reducedMotion])

  const isActVisible = (index: number) => reducedMotion || activeAct === index
  const actClass = (index: number, extra = '') =>
    `home-act home-section${isActVisible(index) ? ' is-active' : ''}${extra ? ` ${extra}` : ''}`

  return (
    <div className={`home-page${reducedMotion ? ' is-reduced-motion' : ' is-cinematic'}`}>
      <canvas ref={canvasRef} className="home-stage-canvas" aria-hidden="true" />
      <div className="home-stage-vignette" aria-hidden="true" />

      {!reducedMotion ? (
        <div className="home-progress-rail" aria-hidden="true">
          <div ref={progressFillRef} className="home-progress-fill" />
        </div>
      ) : null}

      <div className="home-stage-controls" role="region" aria-label="首页场景控制">
        {!reducedMotion ? (
          <span className="home-act-badge" aria-live="polite">
            ACT 0{activeAct}
          </span>
        ) : null}
        {!reducedMotion ? (
          <button
            type="button"
            className={`home-ctrl-btn${autoRoam ? ' is-active' : ''}`}
            onClick={handleToggleRoam}
            title="自动漫游 / 暂停 (空格)"
          >
            {autoRoam ? (
              <Pause size={13} aria-hidden="true" />
            ) : (
              <Play size={13} aria-hidden="true" />
            )}
            <span>{autoRoam ? '暂停漫游' : '自动漫游'}</span>
          </button>
        ) : null}
        <button
          type="button"
          className="home-ctrl-btn home-ctrl-btn--accent"
          onClick={handleLaunchBalloon}
          title="释放 AC 气球 (B)"
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>释放 AC 气球</span>
          {acCount > 0 ? <span className="home-ctrl-badge">{acCount}</span> : null}
        </button>
      </div>

      {!reducedMotion ? (
        <nav className="home-act-rail" aria-label="首页章节导航">
          {homeActs.map((act) => (
            <button
              key={act.code}
              type="button"
              className={`home-rail-item${activeAct === act.index ? ' is-active' : ''}`}
              aria-current={activeAct === act.index ? 'step' : undefined}
              onClick={() => handleJumpToAct(act.index)}
            >
              <span className="home-rail-text">{act.label}</span>
              <span className="home-rail-tick" aria-hidden="true" />
            </button>
          ))}
        </nav>
      ) : null}

      <div className="home-toast-box" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="home-toast">
            <strong>{toast.tag}</strong>
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {!reducedMotion ? (
        <div className="home-cinema-hud" aria-hidden="true">
          <span className="hud-hi">ACT 0{activeAct} / 06</span>
          <span>·</span>
          <span ref={hudFovRef}>FOV 40.0°</span>
          <span>·</span>
          <span ref={hudRollRef}>ROLL +0.0°</span>
          <span>·</span>
          <span ref={hudDepthRef}>DEPTH 8.4m</span>
          <span>·</span>
          <span className="hud-ac">AC {acCount > 0 ? `+${acCount}` : '0'}</span>
        </div>
      ) : null}

      {/* ACT 00 · HERO */}
      <section
        id="home-hero"
        className={`home-act home-hero-act${isActVisible(0) ? ' is-active' : ''}`}
        aria-labelledby="home-title"
      >
        <div className="home-act0-anchor">
          <div className="home-eyebrow stagger d1">
            <span>USTS ACM LAND · 苏州科技大学 ACM 集训队</span>
          </div>
          <h1 id="home-title" className="home-hero-h1 stagger d2">
            <span className="sr-only">USTS ACM Land：苏州科技大学 ACM 集训队 — </span>
            把最难的题
            <br />
            <em>留给自己。</em>
          </h1>
          <p className="home-hero-lead stagger d3">
            苏州科技大学 ACM
            集训队的线上主页。记录训练，也记录那些在时间压力下被重新理解的算法、协作与创造力。
          </p>
          <div className="home-hero-specs stagger d3" aria-label="ACM 竞赛基本规格">
            <span>
              <Terminal size={13} aria-hidden="true" /> 一台电脑
            </span>
            <span>
              <Users size={13} aria-hidden="true" /> 三人一队
            </span>
            <span>
              <Timer size={13} aria-hidden="true" /> 五小时
            </span>
          </div>
          <div className="home-hero-actions home-interactive stagger d4">
            <a
              className="home-cta-primary"
              href="#about-acm"
              onClick={(event) => {
                if (!reducedMotion) {
                  event.preventDefault()
                  handleJumpToAct(1)
                }
              }}
            >
              <span>了解 ACM 竞赛</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
            <Link className="home-cta-secondary" to="/learning">
              <BookOpenCheck size={15} aria-hidden="true" />
              <span>新手入门</span>
            </Link>
          </div>
        </div>

        {!reducedMotion ? (
          <div className="home-scroll-cue stagger d4" aria-hidden="true">
            <span>SCROLL · 00/06</span>
            <span className="home-scroll-bar" />
          </div>
        ) : null}
      </section>

      {/* ACT 01 · 01 / 关于竞赛 */}
      <section id="about-acm" className={actClass(1)} aria-labelledby="about-acm-title">
        <div className="home-act1-right">
          <div className="home-section-heading stagger d1">
            <p className="home-eyebrow">01 / 关于竞赛</p>
            <span className="home-section-meta" aria-hidden="true">
              MODE / TEAM×3
            </span>
            <h2 id="about-acm-title" className="home-act-title">
              ACM，不只是把题做出来
            </h2>
          </div>

          <article className="home-card home-interactive stagger d2">
            <div className="home-card-kicker">
              <span>TEAM×3 · 5 HOURS</span>
              <span>算法与建模</span>
            </div>
            <h3 className="home-card-title">三人一机协作攻坚</h3>
            <p className="home-card-desc">
              把复杂条件抽象成严谨模型，在时空限制与罚时压力下不断判断、编码与验证。每解出一道题，志愿者就会给队伍系上一只气球。
            </p>
          </article>

          <article className="home-card home-interactive home-act1-offset stagger d3">
            <div className="home-card-kicker">
              <span>ICPC / CCPC</span>
              <span>协作与判断</span>
            </div>
            <h3 className="home-card-title">智力与创造力的巅峰赛</h3>
            <p className="home-card-desc">
              大家常说的“ACM 竞赛”通常指 ICPC、CCPC
              等大学生程序设计竞赛，全面锤炼建模、表达与临场决策能力。
            </p>
          </article>

          <aside
            className="home-card home-card--accent home-interactive stagger d4"
            aria-label="算法竞赛中的 AI 使用原则"
          >
            <div className="home-card-kicker">
              <span>
                <ShieldCheck size={12} aria-hidden="true" /> AI 使用准则
              </span>
              <span>赛禁学用</span>
            </div>
            <h3 className="home-card-title">赛场禁止，学习鼓励</h3>
            <p className="home-card-desc">
              正式算法竞赛中禁止使用 AI；日常学习与训练中，鼓励用 AI
              辅助理解知识、复盘代码和拓展思路，但要亲自完成推导与验证。
            </p>
          </aside>
        </div>
      </section>

      {/* ACT 02 · 02 / 赛事版图 */}
      <section
        id="contest-map"
        className={actClass(2)}
        aria-labelledby="competition-overview-title"
      >
        <div className="home-act2-topleft stagger d1">
          <div className="home-section-heading">
            <p className="home-eyebrow">02 / 赛事版图</p>
            <span className="home-section-meta" aria-hidden="true">
              CLASS / Ⅰ-B
            </span>
            <h2 id="competition-overview-title" className="home-act-title">
              从省赛到世界赛，认识主要算法竞赛
            </h2>
          </div>
          <div className="home-org-badges" role="group" aria-label="ICPC 与 CCPC 赛事标志">
            <span className="home-org-badge">
              <img
                src={icpcLogoUrl}
                width="18"
                height="17"
                loading="lazy"
                decoding="async"
                alt="ICPC Foundation 标志"
              />
              <span>ICPC / WORLD</span>
            </span>
            <span className="home-org-badge">
              <img
                src={ccpcLogoUrl}
                width="17"
                height="17"
                loading="lazy"
                decoding="async"
                alt="CCPC 标志"
              />
              <span>CCPC / CHINA</span>
            </span>
          </div>
          <p className="home-act2-note">
            以下赛事均属于我校认定的 <strong>Ⅰ乙比赛</strong>；ICPC、CCPC 与 JSCPC
            是三个相互独立的赛事体系；国内大厂技术笔试多采用算法竞赛的 <strong>ACM 模式</strong>。
          </p>
        </div>

        <div className="home-act2-bottomleft stagger d2" role="list" aria-label="主要算法竞赛简介">
          {homeCompetitions.map((competition, index) => (
            <article
              key={competition.letter}
              role="listitem"
              className="home-card home-contest-tile home-interactive"
              onMouseEnter={() => stageRef.current?.setHoveredContest(index)}
              onMouseLeave={() => stageRef.current?.setHoveredContest(-1)}
            >
              <div className="home-contest-top">
                <span className="home-competition-letter">{competition.code}</span>
                <span className="home-contest-scope">{competition.type}</span>
              </div>
              <h3 className="home-contest-name">{competition.name}</h3>
              <p className="home-contest-desc">{competition.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ACT 03 · 03 / 线上公开赛 */}
      <section id="open-contests" className={actClass(3)} aria-labelledby="open-contests-title">
        <div className="home-act3-right">
          <div className="home-section-heading stagger d1">
            <p className="home-eyebrow">03 / 线上公开赛</p>
            <span className="home-section-meta" aria-hidden="true">
              FREQ / 10+ WEEKLY
            </span>
            <h2 id="open-contests-title" className="home-act-title">
              每一周，都有新的比赛可以参加
            </h2>
            <p className="home-act-sub">
              每周都有十场以上面向所有人的线上公开赛，由全球算法爱好者免费组织，供 ACMer
              同步实战与复盘。
            </p>
          </div>

          <div className="home-platform-rows" role="list" aria-label="主要线上公开赛平台">
            {openContestPlatforms.map((platform, index) => {
              const meta = openPlatformMeta[platform]
              return (
                <a
                  key={platform}
                  role="listitem"
                  href={openContestPlatformUrls[platform]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`home-card home-plat-row home-interactive stagger d${Math.min(4, index + 1)}`}
                  onMouseEnter={() => stageRef.current?.setHoveredPlatform(index)}
                  onMouseLeave={() => stageRef.current?.setHoveredPlatform(-1)}
                >
                  <span className="home-plat-idx">{String(index + 1).padStart(2, '0')}</span>
                  <span className="home-plat-code">{meta.code}</span>
                  <span className="home-plat-name">{platformLabels[platform]}</span>
                  <span className="home-plat-tag">
                    {meta.tag}
                    <ArrowUpRight size={12} aria-hidden="true" />
                  </span>
                </a>
              )
            })}
          </div>

          <div className="home-act3-foot home-interactive stagger d4">
            <Link className="home-inline-link" to="/contests/online">
              <Trophy size={14} aria-hidden="true" />
              <span>查看近期线上公开赛日程</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ACT 04 · 04 / 学习资源 */}
      <section id="learning-resources" className={actClass(4)} aria-labelledby="home-vision-title">
        <div className="home-act4-left">
          <div className="home-section-heading stagger d1">
            <p className="home-eyebrow">04 / 学习资源</p>
            <span className="home-section-meta" aria-hidden="true">
              {webChatUiEnabled ? '3 MODULES' : '2 MODULES'}
            </span>
            <h2 id="home-vision-title" className="home-act-title">
              开放资源，帮新手走稳第一步
            </h2>
            <p className="home-act-sub">
              算法竞赛拥有丰富的免费公开训练资料。本网站按知识点与阶段筛选引导，减少摸索成本。
            </p>
          </div>

          <div className="home-resource-stack" role="list" aria-label="学习功能">
            <article
              role="listitem"
              className="home-card home-resource-card home-step-1 home-interactive stagger d2"
            >
              <div className="home-card-kicker">
                <span>
                  <BookOpenCheck size={13} aria-hidden="true" /> STEP 01 · CURATED
                </span>
                <Link to="/learning" className="home-chip-link">
                  已上线<span className="sr-only">：新手学习引导</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </Link>
              </div>
              <h3 className="home-card-title">学习引导</h3>
              <p className="home-card-desc">
                从语法入门、基础算法到专题突破，按知识点组织免费学习路线、题单与阶段目标。
              </p>
            </article>

            <article
              role="listitem"
              className="home-card home-resource-card home-step-2 home-interactive stagger d3"
            >
              <div className="home-card-kicker">
                <span>
                  <CalendarDays size={13} aria-hidden="true" /> STEP 02 · DAILY
                </span>
                <Link to="/daily-problem" className="home-chip-link">
                  已上线<span className="sr-only">：每日一题</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </Link>
              </div>
              <h3 className="home-card-title">每日一题</h3>
              <p className="home-card-desc">
                提供稳定的日常练习入口、打卡记录与赛后题目讨论，持续保持手感。
              </p>
            </article>

            {webChatUiEnabled ? (
              <article
                role="listitem"
                className="home-card home-resource-card home-step-3 home-interactive stagger d4"
              >
                <div className="home-card-kicker">
                  <span>
                    <MessagesSquare size={13} aria-hidden="true" /> STEP 03 · ASSISTANT
                  </span>
                  <Link to="/assistant" className="home-chip-link">
                    {user ? '已上线' : '成员登录后可用'}
                    <span className="sr-only">：AI 学习助手</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
                <h3 className="home-card-title">AI 学习助手</h3>
                <p className="home-card-desc">在站内完成知识问答、代码讲解和训练复盘。</p>
              </article>
            ) : null}
          </div>
        </div>
      </section>

      {/* ACT 05 · 05 / 训练记录 */}
      <section id="training-records" className={actClass(5)} aria-labelledby="platform-title">
        <div className="home-act5-topleft stagger d1">
          <div className="home-section-heading">
            <p className="home-eyebrow">05 / 训练记录</p>
            <span className="home-section-meta" aria-hidden="true">
              SYNC / 2×DAILY
            </span>
            <h2 id="platform-title" className="home-act-title">
              公开数据，是成长的一份记录
            </h2>
          </div>

          <p className="home-storm-quote">如果每道题都发一只气球，教室早就装不下了。</p>

          <div
            className="home-card home-scoreboard home-interactive"
            role="group"
            aria-label="公开数据概览"
            aria-busy={loading}
          >
            <div className="home-scoreboard-metric">
              <strong>
                {loading ? (
                  <>
                    <span aria-hidden="true">--</span>
                    <span className="sr-only">加载中</span>
                  </>
                ) : (
                  formatInteger(totalSolvedCount)
                )}
              </strong>
              <span>累计通过题数</span>
            </div>
            <div className="home-scoreboard-foot">
              {error ? null : (
                <small>{loading ? '数据加载中' : demo ? '当前为演示数据' : '公开数据源'}</small>
              )}
              <Link className="home-inline-link" to="/rankings">
                <span>查看完整榜单</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <p className="home-data-warning" role="status">
            {error ? '实时数据读取失败，当前展示演示数据。' : null}
          </p>
        </div>

        <div className="home-act5-bottomleft stagger d2" role="list" aria-label="统计平台">
          {statPlatforms.map((platform, index) => (
            <div
              key={platform}
              role="listitem"
              className="home-card home-tele-mini home-interactive"
            >
              <span className="home-tele-id">{String(index + 1).padStart(2, '0')}</span>
              <strong className="home-tele-name">{platformLabels[platform]}</strong>
              <small className="home-tele-dim">{platformMetricLabels[platform]}</small>
            </div>
          ))}
        </div>

        <div className="home-act5-bottomright home-card home-interactive stagger d3">
          <div className="home-card-kicker">
            <span>
              <CalendarClock size={12} aria-hidden="true" /> AUTO SYNC
            </span>
            <span>CRON</span>
          </div>
          <dl className="home-cron-list">
            <div className="home-cron-line">
              <dt>每日 07:00 / 19:00</dt>
              <dd>Codeforces、牛客、AtCoder、洛谷</dd>
            </div>
            <div className="home-cron-line">
              <dt>每周二 08:00</dt>
              <dd>XCPC ELO、QOJ</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ACT 06 · 06 / 加入我们 */}
      <section id="join-us" className={actClass(6)} aria-labelledby="join-title">
        <div className="home-act6-wrap">
          <div className="home-section-heading home-act6-heading stagger d1">
            <p className="home-eyebrow">06 / 加入我们</p>
            <span className="home-section-meta" aria-hidden="true">
              CAMPUS / 3 TRACKS
            </span>
            <h2 id="join-title" className="home-act-title">
              在比赛中找到下一段训练
            </h2>
          </div>

          <div className="home-act6-dock">
            <aside
              className="home-card home-dock-col home-interactive stagger d1"
              aria-label={qqGroupName}
            >
              <div>
                <div className="home-card-kicker">
                  <span>校内交流入口</span>
                  <span>QQ GROUP</span>
                </div>
                <h3 className="home-card-title">{qqGroupName}</h3>
                <p className="home-card-desc">
                  QQ 群 {qqGroupNumber}
                  。获取训练安排、校内赛通知与算法入门答疑。每场比赛中表现优异的选手，都有机会加入集训队。
                </p>
              </div>
              <div className="home-qq-stack">
                <div className="home-qq-strip">
                  <span className="home-qq-num">{qqGroupNumber}</span>
                  <button
                    type="button"
                    className="home-mini-btn"
                    onClick={() => void handleCopyQQ()}
                  >
                    {copiedQQ ? (
                      <>
                        <Check size={13} aria-hidden="true" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} aria-hidden="true" />
                        <span>复制群号</span>
                      </>
                    )}
                  </button>
                </div>
                <Link
                  className="home-mini-btn home-mini-btn--primary"
                  to={user ? '/account' : '/register'}
                >
                  <span>{user ? '管理我的资料' : '创建成员账号'}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </aside>

            <div className="home-join-events">
              <article className="home-card home-dock-col home-interactive stagger d2">
                <div>
                  <div className="home-card-kicker">
                    <span>11 月 · 已结束</span>
                    <span>单人赛 · ACM</span>
                  </div>
                  <h3 className="home-card-title">校赛</h3>
                  <p className="home-card-desc">
                    本年度已结束。独立完成算法题目，选拔集训队成员与后续 JSCPC 参赛选手。
                  </p>
                </div>
                <div className="home-dock-actions">
                  <Link className="home-mini-btn" to="/contests/campus">
                    <span>了解校赛</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </article>

              <article className="home-card home-dock-col home-interactive stagger d3">
                <div>
                  <div className="home-card-kicker">
                    <span>03 月</span>
                    <span>面向所有人 · 个人作答</span>
                  </div>
                  <h3 className="home-card-title">天梯赛选拔赛</h3>
                  <p className="home-card-desc">
                    模拟天梯赛三级结构，依据比赛成绩选拔并编排代表学校参加天梯赛的队伍。
                  </p>
                </div>
                <div className="home-dock-actions">
                  <Link className="home-mini-btn" to="/contests/campus?tab=ladder">
                    <span>查看选拔赛</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </article>

              <article className="home-card home-dock-col home-interactive stagger d4">
                <div>
                  <div className="home-card-kicker">
                    <span>不定期 · 多次</span>
                    <span>线下单 / 三人 · ACM</span>
                  </div>
                  <h3 className="home-card-title">练习赛</h3>
                  <p className="home-card-desc">
                    标准 ACM 赛制线下实战，按场次采用单人或三人形式，贯穿学期不定期多次举办。
                  </p>
                </div>
                <div className="home-dock-actions">
                  <Link className="home-mini-btn" to="/contests/campus?tab=practice">
                    <span>查看练习赛</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      {!reducedMotion ? (
        <div ref={scrollTrackRef} className="home-scroll-track" aria-hidden="true" />
      ) : null}
    </div>
  )
}
