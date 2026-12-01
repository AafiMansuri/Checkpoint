// Minimal parser for Valve's text KeyValues (VDF) format, as used by Steam's
// libraryfolders.vdf, appmanifest_*.acf and localconfig.vdf.
export type VdfNode = { [key: string]: string | VdfNode }

export function parseVdf(text: string): VdfNode {
  let i = 0
  const n = text.length

  function skip(): void {
    while (i < n) {
      const c = text[i]
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') i++
      else if (c === '/' && text[i + 1] === '/') {
        while (i < n && text[i] !== '\n') i++
      } else break
    }
  }

  function token(): string | null {
    skip()
    if (i >= n) return null
    const c = text[i]
    if (c === '{' || c === '}') {
      i++
      return c
    }
    if (c === '"') {
      i++
      let out = ''
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < n) {
          const e = text[i + 1]
          out += e === 'n' ? '\n' : e === 't' ? '\t' : e
          i += 2
        } else out += text[i++]
      }
      i++ // closing quote
      return out
    }
    // Unquoted token
    let out = ''
    while (i < n && !/[\s{}"]/.test(text[i])) out += text[i++]
    return out
  }

  function object(): VdfNode {
    const obj: VdfNode = {}
    for (;;) {
      const key = token()
      if (key === null || key === '}') return obj
      const next = token()
      if (next === null) return obj
      if (next === '{') obj[key] = object()
      else obj[key] = next
    }
  }

  return object()
}

/** Case-insensitive child lookup (Steam isn't consistent: "apps" vs "Apps"). */
export function child(node: VdfNode | string | undefined, key: string): VdfNode | string | undefined {
  if (!node || typeof node === 'string') return undefined
  if (key in node) return node[key]
  const k = Object.keys(node).find((x) => x.toLowerCase() === key.toLowerCase())
  return k === undefined ? undefined : node[k]
}

export function path(node: VdfNode | undefined, ...keys: string[]): VdfNode | string | undefined {
  let cur: VdfNode | string | undefined = node
  for (const k of keys) cur = child(cur, k)
  return cur
}
