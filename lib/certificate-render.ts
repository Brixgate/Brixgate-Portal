import QRCode from 'qrcode'

// The certificate is designed in Figma and exported as an SVG template with
// {{placeholders}}. Students never see the SVG: we fill it in, embed the fonts,
// and rasterise it to a PNG so it looks identical on every device.

const TEMPLATE_URL = '/Brixgate_Certificate_light_.svg'
const FONT_DIR = '/fonts/certificate'
const WIDTH = 1188
const HEIGHT = 840
const SAMPLE_CREDENTIAL_ID = 'BXG-CYB-2609-0147'

// Right-hand limits (in template units) that long text must shrink to fit.
const CONTENT_RIGHT = 1108
const SIGNATURE_RIGHT = 470

interface FontSpec {
  family: string
  weight: string
  style: 'normal' | 'italic'
  file: string
  optional?: boolean
}

const FONTS: FontSpec[] = [
  { family: 'Poppins',    weight: '400', style: 'normal', file: 'poppins-400.woff2' },
  { family: 'Poppins',    weight: '600', style: 'normal', file: 'poppins-600.woff2' },
  { family: 'Poppins',    weight: '700', style: 'normal', file: 'poppins-700.woff2' },
  { family: 'Caladea',    weight: '400', style: 'italic', file: 'caladea-400-italic.woff2' },
  { family: 'Carlito',    weight: '400', style: 'normal', file: 'carlito-400.woff2' },
  { family: 'Carlito',    weight: '700', style: 'normal', file: 'carlito-700.woff2' },
  { family: 'DM Sans',    weight: '700', style: 'normal', file: 'dm-sans-700.woff2' },
  { family: 'Inter',      weight: '400', style: 'normal', file: 'inter-400.woff2' },
  { family: 'Paralucent', weight: '700', style: 'normal', file: 'paralucent-700.otf', optional: true },
]

// Used when an optional font file is not deployed.
const FALLBACK_FAMILY: Record<string, string> = { Paralucent: 'Poppins' }

const MEASURE_PREFIX = 'BXGCert '

interface LoadedFonts { css: string; available: Set<string> }

let fontsPromise: Promise<LoadedFonts> | null = null

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)))
  }
  return btoa(binary)
}

async function loadFont(spec: FontSpec): Promise<string | null> {
  try {
    const res = await fetch(`${FONT_DIR}/${spec.file}`)
    if (!res.ok) throw new Error(`Font ${spec.file} returned ${res.status}`)
    const buf = await res.arrayBuffer()
    const isOtf = spec.file.endsWith('.otf')
    const mime = isOtf ? 'font/otf' : 'font/woff2'
    const format = isOtf ? 'opentype' : 'woff2'
    const css = `@font-face{font-family:'${spec.family}';font-weight:${spec.weight};font-style:${spec.style};` +
      `src:url(data:${mime};base64,${toBase64(buf)}) format('${format}');}`
    // Register a copy in the page too, so text can be measured with the same font.
    const face = new FontFace(`${MEASURE_PREFIX}${spec.family}`, buf.slice(0), {
      weight: spec.weight, style: spec.style,
    })
    await face.load()
    document.fonts.add(face)
    return css
  } catch (err) {
    if (spec.optional) return null
    throw err
  }
}

function loadFonts(): Promise<LoadedFonts> {
  if (!fontsPromise) {
    fontsPromise = Promise.all(FONTS.map(loadFont))
      .then(results => {
        const available = new Set<string>()
        results.forEach((css, i) => { if (css) available.add(FONTS[i].family) })
        return { css: results.filter(Boolean).join(''), available }
      })
      .catch(err => { fontsPromise = null; throw err })
  }
  return fontsPromise
}

export interface CertificateData {
  fullName: string
  programme: string
  completionDate: string
  instructorName: string
  credentialId: string
  verifyUrl: string
}

function numericWeight(weight: string | null): string {
  if (!weight || weight === 'normal') return '400'
  if (weight === 'bold') return '700'
  return weight
}

// Returns the font size at which `text` fits in `maxWidth`, never larger than `base`.
function fittedSize(text: string, el: Element, family: string, base: number, maxWidth: number): number {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx || maxWidth <= 0) return base
  const weight = numericWeight(el.getAttribute('font-weight'))
  const style = el.getAttribute('font-style') ?? 'normal'
  ctx.font = `${style} ${weight} ${base}px "${MEASURE_PREFIX}${family}"`
  const width = ctx.measureText(text).width
  if (width <= maxWidth) return base
  return Math.floor((base * maxWidth / width) * 10) / 10
}

interface Field { token: string; value: string; right?: number }

function fillTemplate(raw: string, data: CertificateData, fonts: LoadedFonts, qrDataUri: string): string {
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml')
  const svg = doc.documentElement
  if (svg.nodeName !== 'svg') throw new Error('Certificate template is not a valid SVG')

  const fields: Field[] = [
    { token: '{{fullname}}',        value: data.fullName,       right: CONTENT_RIGHT },
    { token: '{{programme}}',       value: data.programme,      right: CONTENT_RIGHT },
    { token: '{{instructor-name}}', value: data.instructorName, right: SIGNATURE_RIGHT },
    { token: '{{completion-date}}', value: data.completionDate, right: CONTENT_RIGHT },
    { token: SAMPLE_CREDENTIAL_ID,  value: data.credentialId },
  ]

  svg.querySelectorAll('text').forEach(textEl => {
    // Swap fonts that are not deployed for their fallback.
    const declared = textEl.getAttribute('font-family') ?? ''
    const family = fonts.available.has(declared) ? declared : (FALLBACK_FAMILY[declared] ?? declared)
    if (family !== declared) textEl.setAttribute('font-family', family)

    const spans = textEl.querySelectorAll('tspan')
    const targets: Element[] = spans.length ? Array.from(spans) : [textEl]
    for (const target of targets) {
      const field = fields.find(f => target.textContent?.includes(f.token))
      if (!field) continue
      const text = (target.textContent ?? '').replace(field.token, field.value)
      target.textContent = text
      if (field.right) {
        const x = parseFloat(target.getAttribute('x') ?? textEl.getAttribute('x') ?? '0')
        const base = parseFloat(textEl.getAttribute('font-size') ?? '16')
        const size = fittedSize(text, textEl, family, base, field.right - x)
        if (size !== base) textEl.setAttribute('font-size', String(size))
      }
    }
  })

  const ns = 'http://www.w3.org/2000/svg'
  const style = doc.createElementNS(ns, 'style')
  style.textContent = fonts.css
  svg.insertBefore(style, svg.firstChild)

  // The template has a sample QR code in a white box at (1014, 698)–(1114, 798).
  const qrBox = doc.createElementNS(ns, 'rect')
  qrBox.setAttribute('x', '1014'); qrBox.setAttribute('y', '698')
  qrBox.setAttribute('width', '100'); qrBox.setAttribute('height', '100')
  qrBox.setAttribute('fill', 'white')
  const qr = doc.createElementNS(ns, 'image')
  qr.setAttribute('x', '1016'); qr.setAttribute('y', '700')
  qr.setAttribute('width', '96'); qr.setAttribute('height', '96')
  qr.setAttribute('href', qrDataUri)
  qr.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.appendChild(qrBox)
  svg.appendChild(qr)

  svg.setAttribute('width', String(WIDTH))
  svg.setAttribute('height', String(HEIGHT))
  return new XMLSerializer().serializeToString(doc)
}

/** Builds the student's certificate as a PNG (2× the template size by default). */
export async function renderCertificatePng(data: CertificateData, scale = 2): Promise<Blob> {
  const [raw, fonts, qrDataUri] = await Promise.all([
    fetch(TEMPLATE_URL).then(res => {
      if (!res.ok) throw new Error(`Certificate template returned ${res.status}`)
      return res.text()
    }),
    loadFonts(),
    QRCode.toDataURL(data.verifyUrl, { width: 300, margin: 1, color: { dark: '#021024', light: '#FFFFFF' } }),
  ])

  const svgText = fillTemplate(raw, data, fonts, qrDataUri)
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    // Safari can report the image ready before its embedded fonts are applied.
    await new Promise(resolve => setTimeout(resolve, 150))

    const canvas = document.createElement('canvas')
    canvas.width = WIDTH * scale
    canvas.height = HEIGHT * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not supported in this browser')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
