/** 把 data/courses.json 压成紧凑 JSON 写到 public/data/，供 PWA 同源检查内容更新（同时减小体积） */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const raw = readFileSync(join(root, 'data', 'courses.json'), 'utf8')
const destDir = join(root, 'public', 'data')
const compact = JSON.stringify(JSON.parse(raw))

mkdirSync(destDir, { recursive: true })
writeFileSync(join(destDir, 'courses.json'), compact)
console.log(`✓ data/courses.json → public/data/courses.json（${raw.length} → ${compact.length} 字节）`)
