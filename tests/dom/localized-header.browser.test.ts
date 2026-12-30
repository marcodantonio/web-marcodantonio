import { expect, test, vi } from 'vitest'
import { bindHeader } from '../../src/layouts/header'
import { SECTIONS } from '../../src/lib/header-options'
import { getTranslations, loadLanguage } from '../../src/i18n'

test('updates both navigation menus and the footer, and releases listeners after the page changes', async () => {
  await Promise.all([loadLanguage('en'), loadLanguage('it')])
  const shell = document.body.appendChild(document.createElement('div'))
  const controller = new AbortController()
  const change = vi.fn()
  const links = SECTIONS.map((id) => '<a href="#' + id + '">' + id + '</a>').join('')
  shell.innerHTML = `<header data-part="site-header"><a data-part="skip"></a><a data-part="mark"></a>
 <a data-part="back"><span></span></a><button type="button" data-part="menu-open"></button>
 <nav>${links}</nav><nav popover id="menu"><button type="button"></button>${links}</nav>
 <fieldset><legend></legend><button type="button" lang="it"></button><button type="button" lang="en"></button></fieldset>
 <fieldset><legend></legend><button type="button" data-preference="light"></button><button type="button" data-preference="dark"></button></fieldset></header>
 <section id="about"></section><footer data-part="site-footer"><a data-part="drop">Explore</a><nav><a></a></nav><button type="button"></button></footer>`
  try {
    const update = bindHeader(change, controller.signal)
    const english = shell.querySelector<HTMLButtonElement>('[lang=en]')!
    update('it', 'light')
    expect(english.getAttribute('aria-pressed')).toBe('false')
    expect(shell.querySelector('footer nav a')?.getAttribute('href')).toBe('/it/privacy')
    english.click()
    expect(change).toHaveBeenCalledExactlyOnceWith('en')
    update('en', 'dark')
    expect(english.getAttribute('aria-pressed')).toBe('true')
    expect(shell.querySelector('[data-preference=dark]')?.getAttribute('aria-pressed')).toBe('true')
    expect(shell.querySelector('footer button')?.textContent).toBe(getTranslations('en').consent.settings)
    for (const nav of shell.querySelectorAll('header nav')) {
      expect(nav.getAttribute('aria-label')).toBe(getTranslations('en').controls.sections)
      expect(Array.from(nav.querySelectorAll('a'), (a) => a.getAttribute('href'))).toEqual(
        SECTIONS.map((id) => '/en#' + id)
      )
    }
    const menu = shell.querySelector<HTMLElement>('#menu')!
    menu.showPopover()
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    click.preventDefault()
    menu.querySelector('a')!.dispatchEvent(click)
    expect(menu.matches(':popover-open')).toBe(false)
    shell.querySelector('footer')!.remove()
    update('it', 'light')
    controller.abort()
    english.click()
    expect(change).toHaveBeenCalledOnce()
  } finally {
    controller.abort()
    shell.remove()
  }
})
