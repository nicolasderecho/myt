// Converts the original card art in `cartas/` into small WebP files in
// `public/cards/`, which is what the app actually serves.
//
// Why: the originals are print-quality (825x1125, ~210 KB each). On screen a
// card is rarely wider than ~200 CSS px, so 400 px wide (2x for retina) is
// plenty and keeps the whole deck well under 1 MB — important for phones.
// A second, 800 px "large" set is used only by the Alt+hover zoom preview and
// is downloaded on demand (only for the cards you actually zoom).
//
// Usage: npm run cards   (re-run whenever art in cartas/ changes)
import { readdir, mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const SRC = path.resolve('cartas')
const OUT = path.resolve('public/cards')
const SIZES = [
  { dir: OUT, width: 400 },
  { dir: path.join(OUT, 'large'), width: 800 },
]
// The full contact sheet is a reference image, not a card.
const SKIP = new Set(['cartas MyT V3.jpg'])
// The art includes a black print *bleed* (the margin a printer trims off):
// 74 px per side on the 825x1125 originals. We crop the same proportion from
// every image so on screen you see the actual card edge. Result: 677x977,
// the ratio used by --card-ratio in src/index.css.
const BLEED_X = 74 / 825
const BLEED_Y = 74 / 1125
// tapa = card back. Renamed so code reads in English.
const RENAME = { tapa: 'back' }

for (const { dir } of SIZES) await mkdir(dir, { recursive: true })
const files = (await readdir(SRC)).filter(
  (f) => /\.(jpe?g|png)$/i.test(f) && !SKIP.has(f),
)

for (const file of files) {
  const base = path.parse(file).name
  const name = RENAME[base] ?? base
  const src = path.join(SRC, file)
  const meta = await sharp(src).metadata()
  const left = Math.round(meta.width * BLEED_X)
  const top = Math.round(meta.height * BLEED_Y)
  const crop = { left, top, width: meta.width - 2 * left, height: meta.height - 2 * top }
  for (const { dir, width } of SIZES) {
    const out = path.join(dir, `${name}.webp`)
    const info = await sharp(src)
      .extract(crop)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(out)
    console.log(`${file} -> ${path.relative('public', out)} (${(info.size / 1024).toFixed(0)} KB)`)
  }
}
