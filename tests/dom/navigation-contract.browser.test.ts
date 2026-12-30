import { expect, test } from 'vitest'
import { installNavigation, syncNavigation } from '../../src/lib/document-navigation'
test('tracks a local page or section through history without taking over server, download and external links', () => {
  const fixture = document.body.appendChild(document.createElement('header'))
  const base = location.origin
  fixture.innerHTML =
    '<a href="/">home</a><a href="/it/">page</a><a href="/it#about">about</a><a href="/it?source=other">query</a><a href="/it" download>file</a><a href="/it" target="_blank">new</a><a href="/it" aria-current="step">given</a><a href="https://outside.test/it">external</a>'
  const read = () => Array.from(fixture.querySelectorAll('a'), (link) => link.getAttribute('aria-current'))
  try {
    installNavigation()
    installNavigation()
    syncNavigation(fixture, new URL('/it?source=local#about', base))
    expect(read()).toEqual([null, 'page', 'location', null, null, null, 'step', null])
    syncNavigation(fixture, new URL('/', base))
    expect(read()).toEqual(['page', null, null, null, null, null, 'step', null])
    const menu = fixture.appendChild(document.createElement('nav'))
    menu.popover = 'manual'
    const link = menu.appendChild(document.createElement('a'))
    link.href = location.href
    menu.showPopover()
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    click.preventDefault()
    link.dispatchEvent(click)
    expect(menu.matches(':popover-open')).toBe(true)
    link.removeAttribute('href')
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(menu.matches(':popover-open')).toBe(true)
    link.href = location.href
    window.addEventListener('click', (event) => event.preventDefault(), { once: true })
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(menu.matches(':popover-open')).toBe(false)
    window.dispatchEvent(new Event('popstate'))
    expect(link.getAttribute('aria-current')).toBe('page')
  } finally {
    fixture.remove()
  }
})
