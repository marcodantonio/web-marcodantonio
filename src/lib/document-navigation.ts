const managed = new WeakSet<HTMLAnchorElement>()
const links = 'header a[href], footer a[href]'

function path(url: URL) {
  return url.pathname.replace(/\/$/u, '') || '/'
}

/** Respect explicit server and scroll-spy states. Never propagate the document query to links. */
export function syncNavigation(root: Document | HTMLElement, current: URL) {
  for (const link of root.querySelectorAll<HTMLAnchorElement>(links)) {
    if (managed.delete(link)) {
      link.removeAttribute('aria-current')
    } else if (link.hasAttribute('aria-current')) {
      continue
    }

    if (link.hasAttribute('download') || link.target || !URL.canParse(link.href)) {
      continue
    }

    const target = new URL(link.href)
    if (
      target.origin !== current.origin ||
      path(target) !== path(current) ||
      (target.search && target.search !== current.search) ||
      (target.hash && target.hash !== current.hash)
    ) {
      continue
    }

    link.setAttribute('aria-current', target.hash ? 'location' : 'page')
    managed.add(link)
  }
}

let installed = false

/** Delegation survives Astro document swaps and restores from browser history. */
export function installNavigation() {
  if (installed) {
    return
  }

  installed = true
  const refresh = () => syncNavigation(document, new URL(location.href))
  document.addEventListener('astro:page-load', refresh)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('hashchange', refresh)
  window.addEventListener('popstate', refresh)
  document.addEventListener('click', (event) => {
    if (
      !(event.target instanceof Element) ||
      event.defaultPrevented ||
      event.button ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }

    const menu = event.target.closest(links)?.closest<HTMLElement>('[popover]')
    if (menu?.hidePopover && menu.matches(':popover-open')) {
      menu.hidePopover()
    }
  })
  refresh()
}
