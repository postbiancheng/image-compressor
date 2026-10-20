/** Batch summary and ZIP names. */

export function savingPercent(items) {
  const done = (items || []).filter((item) => item.status === 'done' && item.result)
  const original = done.reduce((sum, item) => sum + item.file.size, 0)
  const finalSize = done.reduce((sum, item) => sum + item.result.size, 0)
  if (!original || !finalSize) return 0
  return Math.round((1 - finalSize / original) * 100)
}

export function uniqueDownloadName(used, name) {
  if (!used.has(name)) {
    used.add(name)
    return name
  }
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  let index = 2
  let next = `${base}-${index}${ext}`
  while (used.has(next)) {
    index += 1
    next = `${base}-${index}${ext}`
  }
  used.add(next)
  return next
}
