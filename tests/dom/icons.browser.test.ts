/** Exercise the site's actual SVG components, including icons passed through navigation data. */
import { createElement, createRef } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished } from 'vitest'
import * as icons from '../../src/components/ui/icons'

it('renders each local icon as a decorative native SVG by default', () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => flushSync(() => root.unmount()))

  const entries = Object.entries(icons)
  flushSync(() => root.render(entries.map(([name, Icon]) => createElement(Icon, { key: name }))))

  expect(host.childElementCount).toBe(entries.length)
  expect(host.querySelector('[class], [style]')).toBeNull()

  for (const svg of host.children) {
    expect(svg).toBeInstanceOf(SVGSVGElement)
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(svg.getAttribute('stroke')).toBe('currentColor')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('focusable')).toBe('false')
    expect(svg.querySelector('path, circle, rect, line, polyline, ellipse')).not.toBeNull()
  }
})

it('forwards the SVG ref, accessible name, dimensions and caller markers', () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => flushSync(() => root.unmount()))
  const ref = createRef<SVGSVGElement>()
  const props: icons.IconProps = {
    ref,
    size: 18,
    width: 20,
    strokeWidth: 1.6,
    fill: 'currentColor',
    'aria-label': 'Done',
    'data-part': 'status',
  }

  flushSync(() => root.render(createElement(icons.Check, props)))

  const svg = host.querySelector('svg')
  expect.assert(svg)
  expect(ref.current).toBe(svg)
  expect(svg.getAttribute('role')).toBe('img')
  expect(svg.getAttribute('aria-label')).toBe('Done')
  expect(svg.hasAttribute('aria-hidden')).toBe(false)
  expect(svg.getAttribute('width')).toBe('20')
  expect(svg.getAttribute('height')).toBe('18')
  expect(svg.getAttribute('stroke-width')).toBe('1.6')
  expect(svg.getAttribute('fill')).toBe('currentColor')
  expect(svg.getAttribute('data-part')).toBe('status')
})
