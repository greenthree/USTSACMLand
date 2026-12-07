import { expect, test } from '@playwright/test'
import { collectRuntimeErrors } from './helpers'

for (const width of [390, 1440, 1920]) {
  test(`campus contests show completed school contest, ladder qualifier, and offline practice at ${width}px`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')

    const joinSection = page.locator('#join-us')
    await joinSection.scrollIntoViewIfNeeded()
    const events = page.locator('.home-join-events article')
    await expect(events).toHaveCount(3)
    await expect(events.nth(0)).toContainText('校赛')
    await expect(events.nth(0)).toContainText('已结束')
    await expect(events.nth(1)).toContainText('天梯赛选拔赛')
    await expect(events.nth(2)).toContainText('练习赛')

    const schoolContestLink = page.getByRole('link', { name: '了解校赛' })
    await expect(schoolContestLink).toHaveAttribute('href', '/contests/campus')
    await schoolContestLink.scrollIntoViewIfNeeded()
    await schoolContestLink.click()
    await expect(page).toHaveURL(/\/contests\/campus$/)

    const picker = page.getByRole('tablist', { name: '选择校内赛事' })
    await expect(picker.getByRole('tab')).toHaveCount(3)
    await expect(picker.getByRole('tab').nth(0)).toContainText('已结束')
    await expect(picker.getByRole('tab').nth(1)).toContainText('天梯赛选拔赛')
    await expect(picker.getByRole('tab').nth(2)).toContainText('练习赛')

    const checks: Array<{ name: string; expected: string }> = [
      { name: '校赛', expected: '单人赛' },
      { name: '天梯赛选拔赛', expected: '个人选拔赛' },
      { name: '练习赛', expected: '线下单 / 三人' },
    ]

    for (const item of checks) {
      await picker.getByRole('tab', { name: new RegExp(item.name) }).click()
      const heading = page.getByRole('heading', { name: item.name, exact: true, level: 1 })
      await expect(heading).toBeVisible()
      const overview = page.getByLabel(`${item.name}赛制概览`)
      await expect(overview).toContainText(item.expected)
      await expect(page.locator('body')).not.toContainText('新生赛')

      for (const section of await page.locator('.freshman-contest-section').all()) {
        await section.scrollIntoViewIfNeeded()
        await expect
          .poll(() =>
            section.evaluate((el) => {
              const title = el.querySelector('h2')!.getBoundingClientRect()
              return (
                title.left >= 0 &&
                title.right <= innerWidth + 1 &&
                document.documentElement.scrollWidth <= innerWidth + 1
              )
            }),
          )
          .toBe(true)
      }
    }

    await page.goto('/contests/campus')
    await expect(page.getByRole('heading', { name: '校赛', exact: true, level: 1 })).toBeVisible()
    expect(errors).toEqual([])
  })
}
