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
import { existsSync } from 'node:fs'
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

// The expansion (School of Mages). The originals are 170 MB, so they are not in git: without them this
// part is skipped. Their names are in English, and the ids of the app in Spanish.
const EXPANSION_SRC = path.resolve('tabletop/expansion')
const EXPANSION_KINDS = {
  plagiarism: 'plagio',
  spy: 'espia',
  flash: 'flash',
  energy: 'energia',
  Intuiton: 'intuicion',
  interruption: 'interrupcion',
  intelligence: 'inteligencia',
  hardening: 'endurecimiento',
  crack: 'grieta',
  sprint: 'sprint',
  destroy: 'destruir',
  extort: 'extorsion',
  shoot: 'atacar',
  dig: 'excavar',
  hurry: 'apurarse',
  steal: 'asaltar',
  chest: 'cofre',
  'black hole': 'agujero_negro',
  generator: 'generador',
  bomb: 'bomba',
  shield: 'escudo',
  scales: 'balanza',
  books: 'libros',
  ice: 'hielo',
  circle: 'circulo_proteccion',
  fire: 'fuego',
  nullify: 'anulador',
  'power stone': 'piedra_poder',
  'tower stone': 'piedra_torre',
  'mining stone': 'piedra_minera',
  gem: 'gema',
}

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

if (existsSync(EXPANSION_SRC)) {
  for (const [file, kind] of Object.entries(EXPANSION_KINDS)) {
    const src = path.join(EXPANSION_SRC, `${file}.PNG`)
    const crop = await findCard(src)
    for (const { subdir, width } of [{ subdir: '', width: 400 }, { subdir: 'large', width: 800 }]) {
      const out = path.join(OUT, 'expansion', subdir, `${kind}.webp`)
      await mkdir(path.dirname(out), { recursive: true })
      const info = await sharp(src)
        .extract(crop)
        // Exactly the ratio of the base cards. The crops differ from it by less than 1%.
        .resize({ width, height: Math.round((width * 977) / 677), fit: 'fill' })
        .webp({ quality: 80 })
        .toFile(out)
      console.log(`${file} -> ${path.relative('public', out)} (${(info.size / 1024).toFixed(0)} KB)`)
    }
  }
} else {
  console.log('tabletop/expansion is not here: its images were left as they are')
}

/** These were cropped by hand, each with a different black margin. So look for the first rows and columns that aren't black. */
async function findCard(src) {
  const { data, info } = await sharp(src).flatten({ background: '#000' }).greyscale().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const mean = (count, at) => Array.from({ length: count }, (_, i) => data[at(i)]).reduce((a, b) => a + b) / count
  const isCardRow = (y) => mean(w, (x) => y * w + x) >= 20
  const isCardColumn = (x) => mean(h, (y) => y * w + x) >= 20
  const EDGE = 10 // some have a thin white line along the border of the file
  let [top, bottom, left, right] = [EDGE, h - 1 - EDGE, EDGE, w - 1 - EDGE]
  while (!isCardRow(top)) top++
  while (!isCardRow(bottom)) bottom--
  while (!isCardColumn(left)) left++
  while (!isCardColumn(right)) right--
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}
