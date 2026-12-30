type SearchRoot = Pick<ParentNode, 'querySelector'>

/** Resolve required markup inside its owner. Validate the runtime interface when the caller provides one. */
export function requireControl<T extends Element = HTMLElement>(
  root: SearchRoot,
  selector: string,
  type?: new () => T
): T {
  const element = root.querySelector<T>(selector)
  if (!element || (type && !(element instanceof type))) throw new Error('Missing element: ' + selector)
  return element
}

export function documentControl<T extends Element = HTMLElement>(selector: string, root: SearchRoot = document) {
  return requireControl<T>(root, selector)
}
