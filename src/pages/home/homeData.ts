import { openContestPlatforms, platformLabels } from '../../lib/platforms'

export type OpenContestPlatform = (typeof openContestPlatforms)[number]

export const icpcLogoUrl = `${import.meta.env.BASE_URL}icpc-foundation.png`
export const ccpcLogoUrl = `${import.meta.env.BASE_URL}ccpc-logo.png`

export const statPlatforms = Object.keys(platformLabels) as (keyof typeof platformLabels)[]

export const qqGroupName = 'USTS算法小白交流群'
export const qqGroupNumber = '721375856'

export type CompetitionLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

export interface HomeCompetition {
  letter: CompetitionLetter
  code: string
  name: string
  fullName: string
  description: string
  type: string
}

export const homeCompetitions: HomeCompetition[] = [
  {
    letter: 'A',
    code: 'A · WORLD',
    name: 'ICPC',
    fullName: '国际大学生程序设计竞赛',
    description: '面向全球高校的三人团队赛，经区域赛晋级全球总决赛。',
    type: '团队 · 国际',
  },
  {
    letter: 'B',
    code: 'B · CHINA',
    name: 'CCPC',
    fullName: '中国大学生程序设计竞赛',
    description: '国内高水平三人团队赛事，设分站赛、女生专场和总决赛。',
    type: '团队 · 全国',
  },
  {
    letter: 'C',
    code: 'C · PROVINCE',
    name: '华为杯 JSCPC',
    fullName: '江苏省大学生程序设计大赛',
    description: '面向江苏高校的省级程序设计赛事，以团队协作完成攻坚。',
    type: '团队 · 省级',
  },
  {
    letter: 'D',
    code: 'D · INDIVIDUAL',
    name: '蓝桥杯',
    fullName: '全国软件和信息技术专业人才大赛',
    description: '按组别开展的个人程序设计竞赛，覆盖省赛与全国总决赛。',
    type: '个人 · 全国',
  },
  {
    letter: 'E',
    code: 'E · LADDER',
    name: '天梯赛',
    fullName: '中国高校计算机大赛团体程序设计天梯赛',
    description: '选手独立答题、成绩按团队汇总，兼顾个人与学校实力。',
    type: '团体计分',
  },
  {
    letter: 'F',
    code: 'F · ASTAR',
    name: '百度之星',
    fullName: '程序设计大赛',
    description: '面向高校选手与开发者的个人算法竞赛，强调综合编程能力。',
    type: '个人 · 全国',
  },
]

export const openPlatformMeta: Record<OpenContestPlatform, { code: string; tag: string }> = {
  codeforces: { code: 'CF', tag: '全球周赛 · Rating' },
  atcoder: { code: 'AT', tag: 'ABC / ARC 思维' },
  nowcoder: { code: 'NC', tag: '周赛 / 小白月赛' },
  luogu: { code: 'LG', tag: '基础题单与月赛' },
  qoj: { code: 'QOJ', tag: '区域赛真题重现' },
}

export interface HomeActMeta {
  index: number
  code: string
  label: string
  anchorId: string
}

export const homeActs: HomeActMeta[] = [
  { index: 0, code: '00', label: '00 HERO', anchorId: 'home-hero' },
  { index: 1, code: '01', label: '01 竞赛', anchorId: 'about-acm' },
  { index: 2, code: '02', label: '02 版图', anchorId: 'contest-map' },
  { index: 3, code: '03', label: '03 公开赛', anchorId: 'open-contests' },
  { index: 4, code: '04', label: '04 资源', anchorId: 'learning-resources' },
  { index: 5, code: '05', label: '05 记录', anchorId: 'training-records' },
  { index: 6, code: '06', label: '06 加入', anchorId: 'join-us' },
]

export const problemLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
