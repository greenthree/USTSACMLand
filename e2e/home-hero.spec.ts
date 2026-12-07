import { expect, test } from '@playwright/test'
import { collectRuntimeErrors } from './helpers'

test.describe('reduced motion homepage layout', () => {
  for (const width of [320, 390, 430, 768, 1024, 1440, 1920]) {
    test(`home hero and stage stay inside the viewport at ${width}px`, async ({ page }) => {
      const errors = collectRuntimeErrors(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 1080 })
      await page.goto('/')

      for (let visit = 0; visit < 2; visit += 1) {
        await expect(page.locator('canvas.home-stage-canvas')).toBeVisible()
        await expect(page.getByRole('heading', { name: /USTS ACM Land/ })).toBeVisible()
        await expect
          .poll(() =>
            page.evaluate(() => {
              const anchor = document.querySelector('.home-act0-anchor')!.getBoundingClientRect()
              const copyFits =
                anchor.width > 0 && anchor.left >= 0 && anchor.right <= innerWidth + 1
              return document.documentElement.scrollWidth <= innerWidth + 1 && copyFits
            }),
          )
          .toBe(true)

        if (visit === 0) {
          await page.getByRole('link', { name: '新手入门', exact: true }).click()
          await expect(page).toHaveURL(/\/learning$/)
          await expect(page.getByRole('heading', { name: /新手学习引导/ })).toBeVisible()
          await page.getByRole('link', { name: /USTS ACM Land/ }).click()
          await expect(page).toHaveURL(/\/$/)
        }
      }
      expect(errors).toEqual([])
    })
  }

  for (const width of [320, 390, 430, 768, 1024, 1440, 1920]) {
    test(`home sections keep their content readable at ${width}px`, async ({ page }) => {
      const errors = collectRuntimeErrors(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await expect(page.locator('.home-section')).toHaveCount(6)

      for (let visit = 0; visit < 2; visit += 1) {
        for (const section of await page.locator('.home-section').all()) {
          await section.scrollIntoViewIfNeeded()
          await expect(section.locator('h2')).toBeVisible()
          await expect
            .poll(() =>
              section.evaluate((element) => {
                const content = element.querySelectorAll(
                  'h2, h3, p, article, a, .home-section-meta',
                )
                return [...content]
                  .filter((item) => {
                    const box = item.getBoundingClientRect()
                    return box.width > 0 && (box.left < -1 || box.right > innerWidth + 1)
                  })
                  .map((item) => item.textContent?.trim().slice(0, 40))
              }),
            )
            .toEqual([])
        }
        if (visit === 0) {
          await page.locator('.home-hero-actions').getByRole('link', { name: '新手入门' }).click()
          await expect(page.getByRole('heading', { name: /新手学习引导/ })).toBeVisible()
          await page.getByRole('link', { name: /USTS ACM Land/ }).click()
          await expect(page).toHaveURL(/\/$/)
          await expect(page.locator('.home-section')).toHaveCount(6)
        }
      }
      expect(errors).toEqual([])
    })
  }
})

test.describe('cinematic 3D homepage choreography', () => {
  test('navigates acts and launches AC balloons on desktop without overflow', async ({ page }) => {
    const errors = collectRuntimeErrors(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')

    await expect(page.locator('.home-page.is-cinematic')).toBeVisible()
    await expect(page.locator('canvas.home-stage-canvas')).toBeVisible()
    await expect(page.getByRole('heading', { name: /USTS ACM Land/ })).toBeVisible()

    // Launch AC celebration balloon
    const balloonBtn = page.getByRole('button', { name: /释放 AC 气球/ })
    await balloonBtn.click()
    await expect(balloonBtn).toContainText('1')

    // Jump to Act 06 via act rail
    await page.getByRole('button', { name: '06 加入' }).click()
    await expect(page.locator('#join-us.is-active')).toBeVisible({ timeout: 5000 })
    await expect(page.getByRole('link', { name: '了解校赛' })).toBeVisible()

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )
    expect(noOverflow).toBe(true)
    expect(errors).toEqual([])
  })

  test('keeps cinematic controls and active act bounded at 390px mobile', async ({ page }) => {
    const errors = collectRuntimeErrors(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')

    await expect(page.locator('.home-page.is-cinematic')).toBeVisible()
    await expect(page.getByRole('heading', { name: /USTS ACM Land/ })).toBeVisible()
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )
    expect(noOverflow).toBe(true)
    expect(errors).toEqual([])
  })
})

test('home mobile menu opens learning and closes after navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '打开导航' }).click()
  await page.getByRole('button', { name: '学习', exact: true }).click()
  await page
    .getByRole('group', { name: '学习导航', exact: true })
    .getByRole('link', { name: '新手入门' })
    .click()
  await expect(page.getByRole('heading', { name: /新手学习引导/ })).toBeVisible()
  await expect(page.getByRole('button', { name: '打开导航' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})
