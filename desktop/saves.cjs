const keys = ['rezelos.saves','rezelos.progress','rezelos.settings','rezelos.language']
const object = value => value && typeof value === 'object' && !Array.isArray(value)
function parse(text) {
  const data = JSON.parse(text, (key,value) => {
    if (['__proto__','constructor','prototype'].includes(key)) throw Error('Invalid property')
    return value
  })
  if (data.format !== 'rezelos-1' || !object(data.values)) throw Error('Expected a ReZERO save backup.')
  const values = {}
  for (const key of keys) {
    const raw = data.values[key]
    if (raw == null) continue
    if (typeof raw !== 'string') throw Error('Invalid ' + key)
    if (key === 'rezelos.language') {
      if (!['en','ja'].includes(raw)) throw Error('Unknown language')
    } else {
      const value = JSON.parse(raw, (k,v) => {
        if (['__proto__','constructor','prototype'].includes(k)) throw Error('Invalid property')
        return v
      })
      if (!object(value)) throw Error('Invalid ' + key)
      if (key === 'rezelos.saves') for (const [slot,s] of Object.entries(value)) {
        if (!/^(auto|s\d+)$/.test(slot) || !Number.isInteger(s?.line) || !Number.isInteger(s.section)
            || !Array.isArray(s.points)) throw Error('Invalid save slot ' + slot)
      }
      if (key === 'rezelos.progress' && (!object(value.cleared) || !object(value.seen))) throw Error('Invalid progress')
    }
    values[key] = raw
  }
  if (!Object.keys(values).length) throw Error('No player data found.')
  return values
}
// Runs in the viewer origin. Restore all previous values on quota errors.
function storage(keys, replacement) {
  const before = Object.fromEntries(keys.map(k => [k,localStorage.getItem(k)]))
  function apply(values) {
    for (const k of keys) localStorage.removeItem(k)
    for (const k of keys) if (values[k] != null) localStorage.setItem(k,values[k])
  }
  if (replacement) {
    try { apply(replacement) } catch (e) { apply(before); throw e }
  }
  return JSON.stringify({format:'rezelos-1',values:before})
}
module.exports = {keys, parse, storage}
