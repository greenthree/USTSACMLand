import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right'
import Award from 'lucide-react/dist/esm/icons/award'
import CalendarRange from 'lucide-react/dist/esm/icons/calendar-range'
import Code2 from 'lucide-react/dist/esm/icons/code-2'
import FlagTriangleRight from 'lucide-react/dist/esm/icons/flag-triangle-right'
import Laptop from 'lucide-react/dist/esm/icons/laptop'
import ListOrdered from 'lucide-react/dist/esm/icons/list-ordered'
import MessagesSquare from 'lucide-react/dist/esm/icons/messages-square'
import Monitor from 'lucide-react/dist/esm/icons/monitor'
import Snowflake from 'lucide-react/dist/esm/icons/snowflake'
import Timer from 'lucide-react/dist/esm/icons/timer'
import Trophy from 'lucide-react/dist/esm/icons/trophy'
import UserRound from 'lucide-react/dist/esm/icons/user-round'
import UsersRound from 'lucide-react/dist/esm/icons/users-round'
import Wifi from 'lucide-react/dist/esm/icons/wifi'
import { type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import './freshman-contest.css'
import {
  ladderTimeline,
  practiceTimeline,
  schoolTimeline,
  type ContestKind,
  type ContestTimelineItem,
} from './freshman-contest/freshmanContestData'
import { LadderHero, PracticeHero, SchoolHero } from './freshman-contest/ContestHeroes'
import { SchoolRollboard } from './freshman-contest/SchoolRollboard'

interface ContestTimelineProps {
  items: ContestTimelineItem[]
  lead: string
  freezeTitle: string
  freezeDetail: string
  noteLabel?: string
  noteIcon?: 'freeze' | 'ladder' | 'practice'
  title?: string
  children?: ReactNode
}

function ContestTimeline({
  items,
  lead,
  freezeTitle,
  freezeDetail,
  noteLabel = '最后一小时封榜',
  noteIcon = 'freeze',
  title = '从开场到最终榜',
  children,
}: ContestTimelineProps) {
  const NoteIcon =
    noteIcon === 'ladder' ? ListOrdered : noteIcon === 'practice' ? CalendarRange : Snowflake

  return (
    <section
      id="contest-timeline"
      className="freshman-contest-section freshman-contest-timeline"
      aria-labelledby="contest-timeline-title"
    >
      <header className="freshman-contest-section-heading">
        <p>03 / TIMELINE</p>
        <div>
          <h2 id="contest-timeline-title">{title}</h2>
          <p>{lead}</p>
        </div>
      </header>

      <ol className="freshman-contest-timeline-list">
        {items.map((item, index) => (
          <li key={item.time}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <time>{item.time}</time>
            <div>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="freshman-contest-freeze-note">
        <NoteIcon size={24} aria-hidden="true" />
        <div>
          <p>{noteLabel}</p>
          <h3>{freezeTitle}</h3>
        </div>
        <p>{freezeDetail}</p>
      </div>

      {children}
    </section>
  )
}

interface ContestClosingProps {
  kicker: string
  title: string
  detail: string
  action: string
}

function ContestClosing({ kicker, title, detail, action }: ContestClosingProps) {
  return (
    <section className="freshman-contest-closing" aria-labelledby="contest-closing-title">
      <Trophy size={28} aria-hidden="true" />
      <div>
        <p>{kicker}</p>
        <h2 id="contest-closing-title">{title}</h2>
        <span>{detail}</span>
      </div>
      <Link to="/learning">
        {action}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  )
}

function LadderContestDetails() {
  return (
    <>
      <section
        id="contest-format"
        className="freshman-contest-section freshman-contest-format practice-contest-format"
        aria-labelledby="contest-format-title"
      >
        <header className="freshman-contest-section-heading">
          <p>01 / FORMAT</p>
          <div>
            <h2 id="contest-format-title">先独立完成选拔，再用成绩进入队伍</h2>
            <p>
              天梯赛选拔赛不预先组队，每位选手独立使用一台电脑完成同一套题。比赛模拟天梯赛的三级结构和测试点计分，赛后再依据个人表现编排正式参赛队伍。
            </p>
          </div>
        </header>

        <div className="practice-contest-ladder" aria-label="天梯赛三级赛题结构">
          <article>
            <span>L1</span>
            <div>
              <p>基础级</p>
              <strong>8 题 / 100 分</strong>
            </div>
            <small>覆盖语法、数据处理与基础算法，是全队稳定得分的底座。</small>
          </article>
          <article>
            <span>L2</span>
            <div>
              <p>进阶级</p>
              <strong>4 题 / 100 分</strong>
            </div>
            <small>每题 25 分，进一步考查算法选择、复杂度与完整实现。</small>
          </article>
          <article>
            <span>L3</span>
            <div>
              <p>登顶级</p>
              <strong>3 题 / 90 分</strong>
            </div>
            <small>每题 30 分，留给已建立稳定基础、准备冲击高难题的选手。</small>
          </article>
        </div>

        <div className="practice-contest-selection-band">
          <UserRound size={22} aria-hidden="true" />
          <div>
            <span>QUALIFIER</span>
            <strong>个人独立完成天梯赛选拔赛</strong>
          </div>
          <ArrowRight size={20} aria-hidden="true" />
          <div>
            <span>FORMATION</span>
            <strong>依据成绩编排天梯赛队伍</strong>
          </div>
          <UsersRound size={24} aria-hidden="true" />
        </div>
      </section>

      <section
        id="contest-scoring"
        className="freshman-contest-section freshman-contest-scoring"
        aria-labelledby="contest-scoring-title"
      >
        <header className="freshman-contest-section-heading">
          <p>02 / SCORE</p>
          <div>
            <h2 id="contest-scoring-title">每个测试点，都能留下有效得分</h2>
            <p>
              天梯赛不是只有通过整题才计分。程序通过多少测试点，就获得对应分数；可以反复提交并保留该题最高分，错误提交不扣分。
            </p>
          </div>
        </header>

        <div className="freshman-contest-ranking-grid practice-contest-scoring-grid">
          <article>
            <div className="freshman-contest-rule-icon">
              <Code2 size={22} aria-hidden="true" />
            </div>
            <p>测试点计分</p>
            <h3>先拿得到的分，再继续完善</h3>
            <span>每题得分为通过测试点的分数之和，不必等到整题完全正确才产生有效成绩。</span>
          </article>
          <article>
            <div className="freshman-contest-rule-icon">
              <ListOrdered size={22} aria-hidden="true" />
            </div>
            <p>反复提交</p>
            <h3>保留单题历史最高分</h3>
            <span>
              错误提交不增加罚时，也不扣除已有分数；根据反馈修正程序，逐步争取更多测试点。
            </span>
          </article>
          <div className="freshman-contest-tiebreak">
            <p>个人同分排序参考</p>
            <ol>
              <li>
                <span>01</span>
                <strong>更高梯级得分</strong>
              </li>
              <li>
                <span>02</span>
                <strong>高梯级完整解题数</strong>
              </li>
              <li>
                <span>03</span>
                <strong>最后提交更早</strong>
              </li>
            </ol>
            <small>
              天梯赛选拔赛将参考正式天梯赛的有效分与同分排序逻辑；校内选拔名额、入选分数线和最终排序办法以赛前通知为准。
            </small>
          </div>
        </div>
      </section>

      <ContestTimeline
        items={ladderTimeline}
        lead="赛程模拟正式天梯赛的三小时节奏；比赛日期、签到与现场安排以校内赛前通知为准。"
        freezeTitle="不与一次错误提交较劲，让总分持续向上。"
        freezeDetail="阶段目标不是硬性截止：前 30–60 分钟完成会写的 L1，第 2 小时解决会写的 L2，剩余时间逐题检查未通过的测试点，争取更多部分分。"
        noteLabel="模拟重点"
        noteIcon="ladder"
        title="三小时，分阶段向上攀登"
      />

      <section
        id="contest-ready"
        className="freshman-contest-section freshman-contest-ready"
        aria-labelledby="contest-ready-title"
      >
        <header className="freshman-contest-section-heading">
          <p>04 / READY</p>
          <div>
            <h2 id="contest-ready-title">先证明个人稳定性，再进入队伍编排</h2>
            <p>选拔关注的不只是最高分，也关注基础题完成度、三小时节奏和独立解决问题的稳定性。</p>
          </div>
        </header>

        <div className="freshman-contest-ready-grid">
          <div>
            <UserRound size={22} aria-hidden="true" />
            <strong>独立作答</strong>
            <p>每位选手使用独立设备完成比赛，不与他人讨论。</p>
          </div>
          <div>
            <Code2 size={22} aria-hidden="true" />
            <strong>理解部分分</strong>
            <p>根据测试点反馈修正边界，让不完整方案也产生有效进展。</p>
          </div>
          <div>
            <Timer size={22} aria-hidden="true" />
            <strong>三小时节奏</strong>
            <p>先稳定基础级，再根据剩余时间选择进阶或登顶题目。</p>
          </div>
          <div>
            <Laptop size={22} aria-hidden="true" />
            <strong>熟悉环境</strong>
            <p>提前确认语言、编辑器与评测方式，具体设备要求以通知为准。</p>
          </div>
        </div>

        <div className="freshman-contest-awards">
          <div className="freshman-contest-awards-heading">
            <Award size={26} aria-hidden="true" />
            <div>
              <p>SELECTION</p>
              <h3>代表学校参加团体程序设计天梯赛</h3>
            </div>
          </div>
          <p>
            天梯赛选拔赛用于选拔参加“中国高校计算机大赛——团体程序设计天梯赛”的选手。比赛结束后，集训队将结合总分、各梯级得分与稳定性编排正式参赛队伍；入选人数和递补规则以当年校内通知为准。
          </p>
        </div>
      </section>

      <ContestClosing
        kicker="EARN YOUR PLACE"
        title="先独立完成一场选拔，再用成绩进入合适的队伍。"
        detail="赛后结合总分、梯级分布与稳定性编排天梯赛正式队伍。"
        action="开始个人训练"
      />
    </>
  )
}

function SchoolContestDetails() {
  return (
    <>
      <section
        id="contest-format"
        className="freshman-contest-section freshman-contest-format school-contest-format"
        aria-labelledby="contest-format-title"
      >
        <header className="freshman-contest-section-heading">
          <p>01 / FORMAT</p>
          <div>
            <h2 id="contest-format-title">一人一台电脑，独立完成每一次判断</h2>
            <p>
              本年度校赛已结束。每位选手独立使用一台电脑，在三小时内解决尽可能多的题；读题、推导、编码与调试均由本人完成，根据赛况调整解题顺序。
            </p>
          </div>
        </header>

        <div className="school-contest-team-console" aria-label="ACM 单人赛解题流程">
          <article>
            <UserRound size={22} aria-hidden="true" />
            <span>01 / READ</span>
            <h3>独立读题</h3>
            <p>浏览全部题目，识别可做题、风险题和需要继续推导的题，建立自己的解题顺序。</p>
          </article>
          <div className="school-contest-computer">
            <Monitor size={32} aria-hidden="true" />
            <strong>ONE COMPUTER</strong>
            <span>独立编码、调试与提交</span>
          </div>
          <article>
            <Code2 size={22} aria-hidden="true" />
            <span>02 / SOLVE</span>
            <h3>实现与验证</h3>
            <p>将思路写成程序，构造样例、检查边界并独立调试，确认解法正确后再提交。</p>
          </article>
          <article>
            <FlagTriangleRight size={22} aria-hidden="true" />
            <span>03 / DECIDE</span>
            <h3>动态决策</h3>
            <p>根据通过题数、罚时和剩余时间及时换题，避免在一道题上耗尽比赛时间。</p>
          </article>
        </div>
      </section>

      <section
        id="contest-scoring"
        className="freshman-contest-section freshman-contest-scoring"
        aria-labelledby="contest-scoring-title"
      >
        <header className="freshman-contest-section-heading">
          <p>02 / SCORE</p>
          <div>
            <h2 id="contest-scoring-title">先看通过题数，再看总罚时</h2>
            <p>
              传统 ACM 只记录通过与否。没有部分分，每一次错误提交都可能成为最终排名里的二十分钟。
            </p>
          </div>
        </header>

        <div className="school-contest-ranking-rule">
          <article>
            <span>FIRST</span>
            <strong>AC 题数更多</strong>
            <p>通过题数决定排名的第一顺位。每道题只有通过全部测试点后才计入。</p>
          </article>
          <div className="school-contest-ranking-arrow" aria-hidden="true">
            <ArrowRight size={22} />
          </div>
          <article>
            <span>THEN</span>
            <strong>总罚时更少</strong>
            <p>通过题数相同时，总罚时更少的选手排名更高。</p>
          </article>
        </div>

        <div className="school-contest-penalty" aria-label="传统 ACM 罚时公式">
          <div>
            <Timer size={22} aria-hidden="true" />
            <span>PENALTY</span>
          </div>
          <strong>总罚时 = 各题首次通过时刻之和 + 通过前错误提交数 × 20 分钟</strong>
          <p>最终未通过的题目不计罚时；编译错误是否计入错误提交，以比赛平台的现场规则为准。</p>
        </div>
      </section>

      <ContestTimeline
        items={schoolTimeline}
        lead="校赛采用三小时 ACM 单人赛制，本年度校赛已结束；下方保留封榜与滚榜交互演示供熟悉赛制。"
        freezeTitle="看不见结果，也要继续做出自己的判断。"
        freezeDetail="封榜后仍可正常提交并查看本人的评测结果，但其他选手的新结果不会公开。比赛结束后通过滚榜逐步揭晓封榜期间的提交，最终确定名次。"
      >
        <SchoolRollboard />
      </ContestTimeline>

      <section
        id="contest-ready"
        className="freshman-contest-section freshman-contest-ready"
        aria-labelledby="contest-ready-title"
      >
        <header className="freshman-contest-section-heading">
          <p>04 / READY</p>
          <div>
            <h2 id="contest-ready-title">做好个人准备，再进入赛场</h2>
            <p>
              本年度校赛已结束；可通过日常练习赛与公开赛持续打磨，备战下一赛季与春季天梯赛选拔赛。
            </p>
          </div>
        </header>

        <div className="freshman-contest-ready-grid">
          <div>
            <UserRound size={22} aria-hidden="true" />
            <strong>个人报名</strong>
            <p>核对个人参赛信息，并按通知独立完成报名。</p>
          </div>
          <div>
            <Laptop size={22} aria-hidden="true" />
            <strong>独立设备</strong>
            <p>每位选手使用一台电脑，提前熟悉指定开发环境。</p>
          </div>
          <div>
            <Wifi size={22} aria-hidden="true" />
            <strong>现场网络</strong>
            <p>连接比赛指定网络，按现场要求使用评测系统。</p>
          </div>
          <div>
            <Code2 size={22} aria-hidden="true" />
            <strong>限时训练</strong>
            <p>练习独立读题、代码复核、样例构造与时间分配。</p>
          </div>
        </div>

        <div className="freshman-contest-awards">
          <div className="freshman-contest-awards-heading">
            <Award size={26} aria-hidden="true" />
            <div>
              <p>SELECTION</p>
              <h3>从校赛走向 JSCPC</h3>
            </div>
          </div>
          <p>
            校赛面向全校，以个人成绩选拔集训队成员与后续华为杯江苏省大学生程序设计大赛（JSCPC）参赛选手。后续组队、具体奖项、名额与选拔办法以通知为准。
          </p>
        </div>
      </section>

      <ContestClosing
        kicker="START YOUR PRACTICE"
        title="从独立解出一道题，到完成一场比赛。"
        detail="本年度校赛已结束，欢迎继续参与日常练习赛、公开赛与春季天梯赛选拔赛。"
        action="开始个人训练"
      />
    </>
  )
}

function PracticeContestDetails() {
  return (
    <>
      <section
        id="contest-format"
        className="freshman-contest-section freshman-contest-format"
        aria-labelledby="contest-format-title"
      >
        <header className="freshman-contest-section-heading">
          <p>01 / FORMAT</p>
          <div>
            <h2 id="contest-format-title">ACM 赛制线下实战，单人与三人灵活切换</h2>
            <p>
              练习赛贯穿学期不定期多次举办，在真实线下机房环境中开展。根据阶段训练目标，不同场次采用单人赛或三人一机团队赛，帮助队员持续保持赛场手感与协作默契。
            </p>
          </div>
        </header>

        <div className="practice-modes-grid" aria-label="练习赛参赛形式">
          <article>
            <div className="freshman-contest-rule-icon">
              <UserRound size={22} aria-hidden="true" />
            </div>
            <p>INDIVIDUAL · 线下单人</p>
            <h3>单人独立实战</h3>
            <span>
              一人一台电脑独立读题、建模与调试，快速定位个人薄弱专题，直接对接校赛、省赛选拔与个人公开赛节奏。
            </span>
          </article>
          <article>
            <div className="freshman-contest-rule-icon">
              <UsersRound size={22} aria-hidden="true" />
            </div>
            <p>TEAM×3 · 线下三人</p>
            <h3>三人一机协作</h3>
            <span>
              还原 ICPC / CCPC / JSCPC
              正式区域赛机时分配，训练分工读题、口头讲清思路、纸面推演与交接调试。
            </span>
          </article>
          <article>
            <div className="freshman-contest-rule-icon">
              <CalendarRange size={22} aria-hidden="true" />
            </div>
            <p>CADENCE · 不定期多次举办</p>
            <h3>高频常态化演练</h3>
            <span>
              结合学期训练进度、公开赛真题重现与赛前冲刺安排不定期开设多场，每场均可独立报名参与。
            </span>
          </article>
        </div>
      </section>

      <section
        id="contest-scoring"
        className="freshman-contest-section freshman-contest-scoring"
        aria-labelledby="contest-scoring-title"
      >
        <header className="freshman-contest-section-heading">
          <p>02 / SCORE</p>
          <div>
            <h2 id="contest-scoring-title">标准 ACM 赛制计分，锤炼一次通过率</h2>
            <p>
              练习赛全程采用与正式区域赛一致的 ACM
              计分规则，无部分分；通过题数优先，同题数比较总罚时，帮助选手在日常训练中养成严谨验证的习惯。
            </p>
          </div>
        </header>

        <div className="school-contest-ranking-rule">
          <article>
            <span>FIRST</span>
            <strong>AC 题数优先</strong>
            <p>单题只有通过全部测试数据才计为通过，鼓励构造边界样例后再提交。</p>
          </article>
          <div className="school-contest-ranking-arrow" aria-hidden="true">
            <ArrowRight size={22} />
          </div>
          <article>
            <span>THEN</span>
            <strong>总罚时更少</strong>
            <p>每道通过题的罚时为首次通过时间加上通过前每次错误提交的 20 分钟罚时。</p>
          </article>
        </div>

        <div className="school-contest-penalty" aria-label="练习赛 ACM 罚时说明">
          <div>
            <Timer size={22} aria-hidden="true" />
            <span>ACM RULES</span>
          </div>
          <strong>总罚时 = 各题首次通过时刻之和 + 通过前错误提交数 × 20 分钟</strong>
          <p>支持现场榜单与封榜模拟；三人场次共享一台电脑与一个团队提交账号，按正式赛纪律执行。</p>
        </div>
      </section>

      <ContestTimeline
        items={practiceTimeline}
        lead="练习赛不定期多次举办，具体时长（通常 3–5 小时）、单/三人形式与题目来源以当场通知为准。"
        freezeTitle="把每一场练习赛，当作正式区域赛的预演。"
        freezeDetail="实战的价值不止在比赛时间内：赛后及时与队友复盘读题失误、实现耗时和换题时机，并完成关键题目的补题，才能让下一次线下赛走得更稳。"
        noteLabel="训练建议"
        noteIcon="practice"
        title="从群内报名到赛后复盘"
      />

      <section
        id="contest-ready"
        className="freshman-contest-section freshman-contest-ready"
        aria-labelledby="contest-ready-title"
      >
        <header className="freshman-contest-section-heading">
          <p>04 / READY</p>
          <div>
            <h2 id="contest-ready-title">线下参与与通知入口</h2>
            <p>
              面向集训队成员及校内所有对算法竞赛感兴趣的同学开放，欢迎按需报名每一场线下练习赛。
            </p>
          </div>
        </header>

        <div className="freshman-contest-ready-grid">
          <div>
            <MessagesSquare size={22} aria-hidden="true" />
            <strong>群内通知</strong>
            <p>每场练习赛时间、地点与报名方式通过 USTS算法小白交流群（QQ 721375856）发布。</p>
          </div>
          <div>
            <UsersRound size={22} aria-hidden="true" />
            <strong>单 / 三人灵活组队</strong>
            <p>单人场次独立报名，三人场次可自行组队或由集训队协调编组。</p>
          </div>
          <div>
            <Laptop size={22} aria-hidden="true" />
            <strong>线下机房环境</strong>
            <p>提前熟悉机房编译工具与评测系统，按要求携带纸质模板（若当场允许）。</p>
          </div>
          <div>
            <Code2 size={22} aria-hidden="true" />
            <strong>赛后补题</strong>
            <p>赛后开放题面与测试数据，建议一周内完成赛时未解出且力所能及的题目。</p>
          </div>
        </div>
      </section>

      <ContestClosing
        kicker="OFFLINE PRACTICE"
        title="多打一场线下实战，就离正式赛场更近一步。"
        detail="加入 QQ 群 721375856 获取最新线下练习赛安排，也可先从线上学习路线开始准备。"
        action="查看学习路线"
      />
    </>
  )
}

function parseContestTab(value: string | null): ContestKind {
  if (value === 'ladder' || value === 'practice' || value === 'school') {
    return value
  }
  return 'school'
}

export function FreshmanContestPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeContest = parseContestTab(searchParams.get('tab'))
  const schoolActive = activeContest === 'school'
  const ladderActive = activeContest === 'ladder'
  const practiceActive = activeContest === 'practice'

  function selectContest(kind: ContestKind) {
    if (kind === 'school') {
      setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: kind }, { replace: true })
    }
  }

  return (
    <div className={`freshman-contest-page is-${activeContest}`}>
      <header className="campus-contest-header" aria-label="校内赛事">
        <div className="campus-header-top">
          <div>
            <p className="campus-header-eyebrow">CAMPUS CONTESTS · 校内赛事</p>
            <p className="campus-header-lead">
              覆盖年度校赛、春季天梯赛选拔赛与常态化线下 ACM 练习赛。
            </p>
          </div>
        </div>

        <div className="campus-contest-picker" role="tablist" aria-label="选择校内赛事">
          <button
            id="contest-picker-school"
            type="button"
            role="tab"
            aria-controls="contest-panel-school"
            aria-selected={schoolActive}
            onClick={() => selectContest('school')}
          >
            <div className="campus-tab-top">
              <span className="campus-tab-idx">01</span>
              <span className="campus-tab-badge is-ended">已结束</span>
            </div>
            <strong>校赛</strong>
            <small>11月 · 单人赛 · 传统 ACM</small>
          </button>
          <button
            id="contest-picker-ladder"
            type="button"
            role="tab"
            aria-controls="contest-panel-ladder"
            aria-selected={ladderActive}
            onClick={() => selectContest('ladder')}
          >
            <div className="campus-tab-top">
              <span className="campus-tab-idx">02</span>
              <span className="campus-tab-badge">3 月</span>
            </div>
            <strong>天梯赛选拔赛</strong>
            <small>个人选拔 · 天梯赛模拟</small>
          </button>
          <button
            id="contest-picker-practice"
            type="button"
            role="tab"
            aria-controls="contest-panel-practice"
            aria-selected={practiceActive}
            onClick={() => selectContest('practice')}
          >
            <div className="campus-tab-top">
              <span className="campus-tab-idx">03</span>
              <span className="campus-tab-badge">不定期</span>
            </div>
            <strong>练习赛</strong>
            <small>ACM 赛制 · 线下单 / 三人</small>
          </button>
        </div>

        {schoolActive ? <SchoolHero /> : ladderActive ? <LadderHero /> : <PracticeHero />}
      </header>

      <nav className="freshman-contest-jump-nav" aria-label="校内赛事页面导航">
        <a href="#contest-format">
          {ladderActive ? '三级赛制' : practiceActive ? '参赛形式' : '传统赛制'}
        </a>
        <a href="#contest-scoring">计分排名</a>
        <a href="#contest-timeline">比赛进程</a>
        <a href="#contest-ready">
          {ladderActive ? '选拔准备' : practiceActive ? '参与方式' : '参赛准备'}
        </a>
      </nav>

      <div className="campus-contest-content" aria-live="polite">
        {ladderActive ? (
          <LadderContestDetails />
        ) : practiceActive ? (
          <PracticeContestDetails />
        ) : (
          <SchoolContestDetails />
        )}
      </div>
    </div>
  )
}
