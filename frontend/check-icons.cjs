// Verifies every Lucide name used by src/components/icons.jsx actually exists
// in the installed version. Run: node check-icons.cjs
const fs = require('fs')
const L = require('lucide-react')

const src = fs.readFileSync('src/components/icons.jsx', 'utf8')
const importBlock = src.slice(src.indexOf('} from'), 0) || src.split("} from 'lucide-react'")[0]
const names = importBlock
  .replace(/[\s\S]*?import\s*{/, '')
  .split(',')
  .map((s) => s.trim())
  .filter((s) => /^[A-Z][A-Za-z0-9]*$/.test(s))

const missing = names.filter((n) => !L[n])
console.log('lucide-react', require('lucide-react/package.json').version)
console.log('names checked:', names.length)
console.log(missing.length ? 'MISSING: ' + missing.join(', ') : 'ALL ICON NAMES RESOLVE')
process.exit(missing.length ? 1 : 0)
