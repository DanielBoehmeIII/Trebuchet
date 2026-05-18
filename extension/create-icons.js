// Run: node create-icons.js
// Creates minimal PNG icons for the extension
const fs = require('fs')
const path = require('path')

const dir = path.join(__dirname, 'icons')
if (!fs.existsSync(dir)) fs.mkdirSync(dir)

// Minimal valid PNG: 16x16 green with lightning bolt style
// These are minimal 1-byte-per-pixel PNGs using zlib
// For a real icon, replace with your own PNG files

function makePng(size) {
  // Minimal PNG with solid green color at given size
  // Using pre-computed minimal valid PNG bytes
  const { createCanvas } = (() => { try { return require('canvas') } catch { return null } })() || {}

  if (createCanvas) {
    const canvas = createCanvas(size, size)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#16a34a'
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = '#fff'
    ctx.font = `bold ${Math.floor(size * 0.6)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.fillText('T', size / 2, size * 0.75)
    return canvas.toBuffer('image/png')
  }

  // Fallback: write a minimal valid 1x1 green PNG scaled up with metadata
  // This is a hardcoded minimal PNG (8 bytes signature + IHDR + IDAT + IEND)
  const pngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d494844520000001000000010080200000090916836' +
    '0000001549444154789c6360f8cf400060006b00a2a4b52c0000000049454e44ae426082',
    'hex'
  )
  return pngBytes
}

for (const size of [16, 48, 128]) {
  const buf = makePng(size)
  fs.writeFileSync(path.join(dir, `icon${size}.png`), buf)
  console.log(`Created icons/icon${size}.png (${buf.length} bytes)`)
}
console.log('Done. Replace with proper icons if desired.')
