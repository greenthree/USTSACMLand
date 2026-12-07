import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right'
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right'
import { contestLogoUrl } from './freshmanContestData'

export function SchoolHero() {
  return (
    <article
      id="contest-panel-school"
      className="campus-contest-banner"
      role="tabpanel"
      aria-labelledby="contest-picker-school"
    >
      <div className="campus-banner-copy">
        <div className="campus-banner-meta">
          <span className="campus-banner-eyebrow">USTS ACM · 11 月</span>
          <span className="campus-status-pill is-ended">已结束</span>
          <span className="campus-meta-tag">面向全校学生</span>
        </div>
        <p className="campus-banner-edition">苏州科技大学程序设计校赛</p>
        <h1 id="school-contest-title">校赛</h1>
        <p className="campus-banner-intro">
          本年度校赛已结束。校赛采用传统 ACM
          单人赛制，一人一台电脑、三小时独立解题，按通过题数与总罚时排名，选拔集训队成员与后续 JSCPC
          参赛选手。
        </p>
        <div className="campus-banner-actions">
          <a className="campus-btn-primary" href="#contest-format">
            <span>查看传统 ACM 赛制</span>
            <ArrowRight size={15} aria-hidden="true" />
          </a>
          <a
            className="campus-btn-secondary"
            href="https://usts.fun/training/21"
            target="_blank"
            rel="noreferrer"
          >
            <span>往届题目入口</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="campus-scoreboard" aria-label="校赛赛制概览">
        <div className="campus-scoreboard-head">
          <img src={contestLogoUrl} alt="USTS ACM" />
          <span>ACM INDIVIDUAL · ENDED</span>
        </div>
        <strong className="campus-scoreboard-clock">03:00:00</strong>
        <div className="campus-scoreboard-tags">
          <span>单人赛</span>
          <span>已结束</span>
          <span>传统 ACM 赛制</span>
        </div>
        <div className="campus-scoreboard-strip" aria-label="传统 ACM 排名要素">
          <div>
            <span>FIRST</span>
            <strong>AC</strong>
            <small>通过题数</small>
          </div>
          <div>
            <span>THEN</span>
            <strong>TIME</strong>
            <small>总罚时</small>
          </div>
          <div>
            <span>WRONG</span>
            <strong>+20</strong>
            <small>分钟罚时</small>
          </div>
        </div>
      </div>
    </article>
  )
}

export function LadderHero() {
  return (
    <article
      id="contest-panel-ladder"
      className="campus-contest-banner"
      role="tabpanel"
      aria-labelledby="contest-picker-ladder"
    >
      <div className="campus-banner-copy">
        <div className="campus-banner-meta">
          <span className="campus-banner-eyebrow">USTS ACM · 3 月</span>
          <span className="campus-status-pill is-active">春季选拔</span>
          <span className="campus-meta-tag">面向全校学生</span>
        </div>
        <p className="campus-banner-edition">团体程序设计天梯赛校内选拔</p>
        <h1 id="ladder-contest-title">天梯赛选拔赛</h1>
        <p className="campus-banner-intro">
          三小时，个人独立作答。天梯赛选拔赛模拟“中国高校计算机大赛——团体程序设计天梯赛”的三级题目结构与测试点计分方式，并依据比赛成绩编排正式参赛队伍。
        </p>
        <div className="campus-banner-actions">
          <a className="campus-btn-primary" href="#contest-format">
            <span>查看天梯赛模拟赛制</span>
            <ArrowRight size={15} aria-hidden="true" />
          </a>
          <a
            className="campus-btn-secondary"
            href="https://usts.fun/training/20"
            target="_blank"
            rel="noreferrer"
          >
            <span>往届题目入口</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="campus-scoreboard" aria-label="天梯赛选拔赛赛制概览">
        <div className="campus-scoreboard-head">
          <img src={contestLogoUrl} alt="USTS ACM" />
          <span>LADDER QUALIFIER</span>
        </div>
        <strong className="campus-scoreboard-clock">03:00:00</strong>
        <div className="campus-scoreboard-tags">
          <span>个人选拔赛</span>
          <span>测试点计分</span>
          <span>赛后队伍编排</span>
        </div>
        <div className="campus-scoreboard-strip" aria-label="天梯赛三级题目结构">
          <div>
            <span>L1 / 基础级</span>
            <strong>08</strong>
            <small>满分 100</small>
          </div>
          <div>
            <span>L2 / 进阶级</span>
            <strong>04</strong>
            <small>满分 100</small>
          </div>
          <div>
            <span>L3 / 登顶级</span>
            <strong>03</strong>
            <small>满分 90</small>
          </div>
        </div>
      </div>
    </article>
  )
}

export function PracticeHero() {
  return (
    <article
      id="contest-panel-practice"
      className="campus-contest-banner"
      role="tabpanel"
      aria-labelledby="contest-picker-practice"
    >
      <div className="campus-banner-copy">
        <div className="campus-banner-meta">
          <span className="campus-banner-eyebrow">USTS ACM · REGULAR</span>
          <span className="campus-status-pill is-active">不定期多次举办</span>
          <span className="campus-meta-tag">线下机房实战</span>
        </div>
        <p className="campus-banner-edition">苏州科技大学 ACM 常规线下实战</p>
        <h1 id="practice-contest-title">练习赛</h1>
        <p className="campus-banner-intro">
          采用标准 ACM
          赛制的线下日常实战。按场次灵活开展单人赛或三人一机团队赛，贯穿学期不定期多次举办，在真实赛场节奏中持续打磨建模、编码与团队配合。
        </p>
        <div className="campus-banner-actions">
          <a className="campus-btn-primary" href="#contest-format">
            <span>查看练习赛说明</span>
            <ArrowRight size={15} aria-hidden="true" />
          </a>
          <a className="campus-btn-secondary" href="#contest-ready">
            <span>参与与通知方式</span>
            <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="campus-scoreboard" aria-label="练习赛赛制概览">
        <div className="campus-scoreboard-head">
          <img src={contestLogoUrl} alt="USTS ACM" />
          <span>ACM OFFLINE PRACTICE</span>
        </div>
        <strong className="campus-scoreboard-clock">ACM · 线下</strong>
        <div className="campus-scoreboard-tags">
          <span>ACM 赛制</span>
          <span>线下单 / 三人</span>
          <span>不定期多次举办</span>
        </div>
        <div className="campus-scoreboard-strip" aria-label="练习赛核心特点">
          <div>
            <span>MODE</span>
            <strong>1 / 3</strong>
            <small>单人或三人</small>
          </div>
          <div>
            <span>VENUE</span>
            <strong>线下</strong>
            <small>机房实战</small>
          </div>
          <div>
            <span>CADENCE</span>
            <strong>多次</strong>
            <small>不定期举办</small>
          </div>
        </div>
      </div>
    </article>
  )
}
