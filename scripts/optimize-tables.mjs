// Converts the original backgrounds of the table in `tabletop/` (not in git) into small WebP
// files in `public/tables/`: the background, and a thumbnail to choose it, so that opening
// "Opciones" doesn't download them all.
//
// Usage: npm run tables   (then add new ones to src/app/useBackground.ts and src/index.css)
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const SRC = path.resolve('tabletop')
const OUT = path.resolve('public/tables')
const TABLES = {
  'dark-wood': 'wall.jpg',
  'brown-wood': 'wooden-bg.jpg',
  'light-wood': 'wooden-bg2.jpg',
}

await mkdir(OUT, { recursive: true })
for (const [name, file] of Object.entries(TABLES)) {
  const original = sharp(path.join(SRC, file))
  const background = original.clone().resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 70 })
  const thumbnail = original.clone().resize({ width: 160, height: 100 }).webp({ quality: 60 })
  for (const [suffix, image] of [['', background], ['-small', thumbnail]]) {
    const info = await image.toFile(path.join(OUT, `${name}${suffix}.webp`))
    console.log(`${file} -> tables/${name}${suffix}.webp (${(info.size / 1024).toFixed(1)} KB)`)
  }
}
