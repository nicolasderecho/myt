// Converts the original card art in `cartas/` into small WebP files in
// `public/cards/`, which is what the app actually serves.
//
// Why: the originals are print-quality (825x1125, ~210 KB each). On screen a
// card is rarely wider than ~200 CSS px, so 400 px wide (2x for retina) is
// plenty and keeps the whole deck well under 1 MB — important for phones.
//
// Usage: npm run cards   (re-run whenever art in cartas/ changes)
import { readdir, mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const SRC = path.resolve('cartas')
const OUT = path.resolve('public/cards')
const WIDTH = 400
// The full contact sheet is a reference image, not a card.
const SKIP = new Set(['cartas MyT V3.jpg'])
// tapa = card back. Renamed so code reads in English.
const RENAME = { tapa: 'back' }

await mkdir(OUT, { recursive: true })
const files = (await readdir(SRC)).filter(
  (f) => /\.(jpe?g|png)$/i.test(f) && !SKIP.has(f),
)

for (const file of files) {
  const base = path.parse(file).name
  const name = RENAME[base] ?? base
  const out = path.join(OUT, `${name}.webp`)
  const info = await sharp(path.join(SRC, file))
    .resize({ width: WIDTH })
    .webp({ quality: 80 })
    .toFile(out)
  console.log(`${file} -> cards/${name}.webp (${(info.size / 1024).toFixed(0)} KB)`)
}
