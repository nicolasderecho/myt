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
  await optimizeRings()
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

/** Two images of each ring: the card, and only the ring in a square for the corner of a player. */
async function optimizeRings() {
  const kinds = {
    denial: 'negacion',
    energy: 'energia',
    inuition: 'intuicion',
    possibilities: 'posibilidades',
    protection: 'proteccion',
    resilience: 'resiliencia',
    'ring of fire': 'fuego',
    shadows: 'sombras',
    spped: 'velocidad',
    tricks: 'trucos',
  }
  const out = path.resolve('public/rings')
  await mkdir(path.join(out, 'icons'), { recursive: true })
  for (const [file, kind] of Object.entries(kinds)) {
    const src = path.join(EXPANSION_SRC, 'rings', `${file}.PNG`)
    const { width: w, height: h } = await sharp(src).metadata()
    const area = (x, y, width, height) => ({
      left: Math.round(x * w),
      top: Math.round(y * h),
      width: Math.round(width),
      height: Math.round(height),
    })
    // Without the black margin, nor most of the empty space above the ring.
    await sharp(src)
      .extract(area(0.02, 0.1, w * 0.96, h * 0.85))
      .resize({ width: 700, height: 890, fit: 'fill' })
      .webp({ quality: 80 })
      .toFile(path.join(out, `${kind}.webp`))
    const side = w * 0.42
    const icon = sharp(src).extract(area(0.29, 0.305 - side / h / 2, side, side)).resize(96)
    if (kind === 'sombras') icon.linear(3, 0) // almost black: as small as this, nothing would be seen
    await icon.webp({ quality: 80 }).toFile(path.join(out, 'icons', `${kind}.webp`))
  }
  await emptyRing(path.join(out, 'icons', 'empty.webp'))
  console.log('10 rings -> rings/')
}

/** The place of a ring I don't have: `tabletop/ring.webp` without its plain background. */
async function emptyRing(out) {
  const { data, info } = await sharp(path.resolve('tabletop/ring.webp'))
    .extract({ left: 88, top: 119, width: 124, height: 124 }) // a square around the ring
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const background = data.slice(0, 3)
  for (let i = 0; i < data.length; i += 4) {
    const difference = Math.max(...background.map((c, j) => Math.abs(c - data[i + j])))
    // The edge of the ring is mixed with the background: fade it instead of cutting it.
    data[i + 3] = Math.min(255, Math.max(0, (difference - 40) * 3))
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .resize(96)
    .modulate({ brightness: 1.5 }) // dark metal, on a dark circle
    .webp({ quality: 85 })
    .toFile(out)
}
