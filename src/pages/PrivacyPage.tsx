import { useCallback, useEffect, useRef, useState } from 'react'
import { checkReferralCodeAvailability } from '../lib/referrals'

export function PrivacyPage() {
  const [referralProgramVisible, setReferralProgramVisible] = useState(false)
  const referralStatusRequestIdRef = useRef(0)

  const loadReferralProgramState = useCallback(async () => {
    const requestId = ++referralStatusRequestIdRef.current
    setReferralProgramVisible(false)

    try {
      const result = await checkReferralCodeAvailability()
      if (requestId !== referralStatusRequestIdRef.current) return
      setReferralProgramVisible(result.programEnabled)
    } catch {
      if (requestId !== referralStatusRequestIdRef.current) return
      setReferralProgramVisible(false)
    }
  }, [])

  useEffect(() => {
    void loadReferralProgramState()

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadReferralProgramState()
    }
    const refreshOnFocus = () => void loadReferralProgramState()
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshOnFocus)

    return () => {
      referralStatusRequestIdRef.current += 1
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshOnFocus)
    }
  }, [loadReferralProgramState])

  return (
    <div className="page legal-page">
      <header className="legal-heading">
        <p className="legal-kicker">USTS ACM Land</p>
        <h1>隐私说明</h1>
        <p>说明成员账号、公开榜单和第三方数据同步涉及的数据范围。</p>
        <small>更新日期：2026 年 12 月 12 日</small>
      </header>

      <article className="legal-body">
        <section>
          <h2>收集的数据</h2>
          <p>
            注册时使用邮箱、密码和姓名。认证由 Supabase Auth
            处理，本项目业务表不读取或保存密码明文。成员资料包括姓名、QQ、年级、专业和竞赛平台账号；同步服务还会保存
            Rating、通过题数、更新时间、历史快照和结构化错误状态。浏览器会在当前设备保存未提交的资料草稿，保存成功、退出或注销后清除。
          </p>
        </section>

        <section>
          <h2>公开范围</h2>
          <p>
            注册后需先完成邮箱确认，之后才能登录。姓名、年级和专业填写完整且成员保持公开状态时，已验证的平台账号、Rating、通过题数、数据更新时间、规范化头像，以及由成功历史快照计算的时间范围刷题增量会显示在公开页面。头像公开地址只使用成员
            UUID，不包含
            QQ。邮箱、QQ、密码、登录令牌、同步错误原文和后台审计详情不进入公开榜单。管理员停用成员后，其资料和头像会从公开页面隐藏并停止同步，但现有账号和业务数据继续保留，直到恢复或永久注销。
          </p>
        </section>

        <section>
          <h2>数据用途</h2>
          <ul>
            <li>确认集训队成员身份并管理平台绑定。</li>
            <li>生成队内 Rating 榜、刷题榜和成员详情。</li>
            <li>提供每日题目、成员完成记录和队内讨论。</li>
            <li>执行定时同步、故障诊断、安全审计和滥用防护。</li>
          </ul>
        </section>

        <section>
          <h2>每日题目与讨论</h2>
          <p>
            每日题目由管理员维护，题面仍保留在对应竞赛平台，本网站只保存题目链接、标题、难度、标签和训练提示。已登录且账号启用的成员可以记录完成状态并参与讨论；讨论作者只在成员范围内显示，管理员可以隐藏不合适的内容。访客可以查看已发布且已到日期的题目，但不能读取成员完成明细或讨论内容，公开页面只展示匿名聚合数量。
          </p>
        </section>

        <section>
          <h2>第三方服务</h2>
          <p>
            GitHub Pages 托管静态前端，Supabase
            提供认证、数据库和服务端函数。同步时会使用成员填写的平台账号查询
            Codeforces、牛客、AtCoder、AtCoder Problems、XCPC ELO、洛谷和
            QOJ；牛客回退查询、洛谷公开练习页抓取和 QOJ 临时登录使用 Firecrawl。成员填写或修改 QQ
            后，只有服务端会把 QQ 号发送给腾讯 QQ
            头像接口以获取头像；浏览器不会取得该请求地址，本站只在私有存储中保留规范化 WebP
            头像和不可逆来源摘要。洛谷查询仅向 Firecrawl 发送目标 UID 的公开练习页地址，不发送洛谷
            Cookie/CSRF，关闭页面缓存并只提取 P/B 已通过题号；QOJ
            登录会发送专用服务账号和目标用户名。上述请求不会发送成员邮箱、QQ
            或本站密码。关闭页面缓存不代表供应商零保留，作业留存仍受 Firecrawl
            政策和配置约束。完整字段、认证方式和保留边界见
            <a
              href="https://github.com/greenthree/USTSACMLand/blob/main/docs/third-party-data-sources.md"
              target="_blank"
              rel="noreferrer"
            >
              第三方数据来源说明
            </a>
            。各服务对请求数据的处理同时受其自身政策和生产配置约束。
          </p>
        </section>

        <section>
          <h2>遗留 AI 学习助手数据</h2>
          <p>
            AI
            学习助手已经退出当前产品范围。生产入口、成员授权、消息请求和图片输入均保持关闭，本站不再把新的成员问题、会话上下文或固定学习助手指令发送给中转站及其上游模型。历史运行期间，该功能只向管理员单独授权的成员开放；浏览器不会获得当时配置的中转站
            Base URL、API Key 或服务端指令，也不能自行选择模型或覆盖这些配置。
          </p>
          <p>
            历史运行期间形成的会话标题、成员问题和模型可见回复仍保存在 Supabase
            私有数据库中，并继续受原有保留和删除规则约束。每个账号最多保留 100 个会话，单个会话最多
            120 条消息且序列化内容不超过 1 MiB；会话最后活动超过 180
            天后自动删除。当前关闭态不提供会话浏览或单会话删除入口；登录成员仍可在“我的资料”导出本人历史，永久注销账号时全部会话和消息随账号级联删除。遗留历史接口只绑定当前登录账号，不接受目标成员
            ID；管理员默认也不能读取其他成员的对话正文。
          </p>
          <p>
            遗留额度、并发控制和故障诊断账本保存成员
            UUID、随机请求标识、不可逆内容指纹、请求状态、时间及聚合 Token
            数。额度账本本身不保存可还原的对话正文。普通成员只能读取自己的累计请求数、已结算与预留
            Token、累计总限额和剩余额度；成员额度不会每日重置。
          </p>
          <p>
            历史请求内容在中转站和上游模型处的留存、训练使用、删除与跨境处理，受当时所选服务及其政策约束；功能关闭后不再产生新的模型请求。
          </p>
        </section>

        <section>
          <h2>导出个人数据</h2>
          <p>
            登录成员可以在“我的资料”中下载版本化 JSON
            文件。导出内容包括本人账号和资料、平台绑定、当前统计与历史快照、同步记录、每日一题完成和讨论记录，以及本人私有的
            AI
            会话、消息、授权限额和聚合用量，以及本人创建的训练目标和历史基线。被管理员隐藏但仍在保留期内的本人讨论也会标明状态后随文件返回。
          </p>
          <p>
            导出接口只绑定当前登录账号，不接受目标成员
            ID；管理员使用该入口时同样只能导出自己。文件不包含密码、登录令牌、服务密钥、中转站配置、内部租约令牌、管理员身份字段或其他成员数据。导出文件由浏览器直接下载，本站不会另存一份导出副本。
          </p>
        </section>

        <section>
          <h2>修改与删除</h2>
          <p>
            成员可以在“我的资料”中更正资料和非 XCPC
            平台账号；平台账号变更后需要重新验证。普通成员可在账号页再次验证当前密码并二次确认后永久注销本人账号，无需由管理员代删。管理员账号必须先完成权限交接和降级，再按普通成员流程注销；需要停用账号或处理错误绑定时，可通过集训队内部渠道联系管理员。
          </p>
          <p>
            永久注销会删除 Auth
            用户、资料、平台绑定、当前统计、历史快照和同步记录，并清除相关审计记录中的个人标识，只保留不可关联成员的匿名删除事件。正在运行同步时，注销会整体失败，不会先删除部分数据。删除前还会在数据库之外保存一个不含成员身份的恢复下限时间；该记录失败时不会执行删除。Supabase、GitHub
            和 Firecrawl
            的既有备份与日志可能按生产配置或服务政策继续保留，本站不能改写已经生成的供应商备份，但禁止把早于最新注销恢复下限的备份恢复上线。
          </p>
        </section>

        {referralProgramVisible ? (
          <section>
            <h2>推荐计划</h2>
            <p>
              每个已注册成员都会拥有一个可分享的邀请码。新成员注册时可以选择填写邀请码；绑定成功后，邀请人会获得额外的
              WebChat 累计 Token
              上限。本站只保存邀请码、绑定关系和奖励次数等必要数据，不会公开被邀请人的邮箱、QQ
              或其他私有标识。成员可以在“我的资料”查看自己的邀请码和奖励摘要，管理员只能看到脱敏后的推荐奖励审计。
            </p>
          </section>
        ) : null}

        <section>
          <h2>安全边界</h2>
          <p>
            本项目仅用于集训队训练与展示，不是学校统一身份系统。请勿复用其他网站的密码，也不要在平台账号字段中填写
            Cookie、Token 或其他秘密。若发现数据泄露或越权问题，请不要在公开 Issue
            中附带敏感信息，应通过 GitHub 私密漏洞报告或集训队内部渠道联系维护者。
          </p>
        </section>
      </article>
    </div>
  )
}
