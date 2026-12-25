// Checks the theme colors against WCAG AA (4.5:1 for normal text, 3:1 for large text and UI borders).
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  const end = css.indexOf('\n}', start)
  const out: Record<string, string> = {}
  for (const m of css.slice(start, end).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1] ?? ''] = (m[2] ?? '').trim()
  return out
}

const dark = block(':root {')
const light = { ...dark, ...block(":root[data-theme='light'] {") }

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}
function lum(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

const pairs: Array<[string, string, number]> = [
  ['ink', 'bg', 4.5], ['ink', 'card', 4.5], ['ink-2', 'card', 4.5], ['muted', 'bg', 4.5], ['muted', 'card', 4.5],
  ['subtle', 'card', 4.5], ['teal', 'card', 4.5], ['teal', 'bg', 4.5], ['accent-hover', 'card', 4.5], ['gold', 'card', 4.5],
  ['danger', 'card', 4.5], ['amber', 'card', 4.5], ['rose', 'card', 4.5], ['accent-contrast', 'accent', 4.5], ['ink', 'card-inner', 4.5],
]

let failed = 0
for (const [name, theme] of [['dark', dark], ['light', light]] as const) {
  for (const [fg, bg, min] of pairs) {
    const a = theme[fg]
    const b = theme[bg]
    if (!a?.startsWith('#') || !b?.startsWith('#')) continue
    const r = ratio(a, b)
    const ok = r >= min
    if (!ok) failed++
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${fg} on ${bg} = ${r.toFixed(2)} (needs ${min})`)
  }
}
console.log(failed === 0 ? 'ALL CONTRAST CHECKS PASSED' : `${failed} CONTRAST CHECKS FAILED`)
process.exit(failed === 0 ? 0 : 1)
