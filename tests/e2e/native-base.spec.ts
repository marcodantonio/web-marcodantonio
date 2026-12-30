/** The contact chapter is rendered by Astro before the existing island mounts. */
import { getTranslations } from '../../src/i18n'
import { expect, test } from './fixture'

test.use({ javaScriptEnabled: false, reducedMotion: 'reduce' })

test('native contact fields keep their labels, submission names and focus without hydration', async ({ page }) => {
  const { contact } = getTranslations('it')
  await page.goto('/')
  const form = page.getByRole('form', { name: `${contact.title} ${contact.titleEm}` })
  const email = form.getByRole('textbox', { name: contact.email })
  const message = form.getByRole('textbox', { name: contact.message })
  const send = form.getByRole('button', { name: contact.send })
  await expect(form).toHaveAttribute('aria-labelledby', 'contact-title')
  await expect(form.locator('label[for="contact-email"]')).toHaveAttribute('data-native-label')
  await expect(email).toHaveAttribute('name', 'senderEmail')
  await expect(email).toHaveAttribute('type', 'email')
  await expect(email).toHaveAttribute('autocomplete', 'email')
  await expect(email).toHaveAttribute('maxlength', '500')
  await expect(message).toHaveAttribute('name', 'message')
  await expect(message).toHaveAttribute('rows', '4')
  await expect(message).toHaveAttribute('maxlength', '5000')
  await expect(message).toHaveCSS('resize', 'vertical')

  for (const field of [email, message]) {
    await expect(field).toHaveAttribute('required')
    await expect(field).toHaveAttribute('data-native-field')
    await expect(field).toHaveCSS('min-inline-size', '0px')
    await expect(field).toHaveCSS('box-sizing', 'border-box')
  }

  await expect(send).toHaveAttribute('type', 'submit')
  await expect(send).toHaveAttribute('data-native-button')
  await expect(send).toBeEnabled()
  await page.emulateMedia({ forcedColors: 'active' })
  await form.locator('label[for="contact-email"]').click()
  await expect(email).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(message).toBeFocused()
  await expect(message).toHaveCSS('outline-width', '3px')
  await page.keyboard.press('Tab')
  await expect(send).toBeFocused()
  await expect(send).toHaveCSS('outline-width', '3px')
})
