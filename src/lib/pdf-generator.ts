import PDFDocument from 'pdfkit'
import { createWriteStream } from 'fs'
import { generatedPath } from './storage'
import type { ParsedDocument } from './pdf-parser'

export interface GeneratedPDF {
  path: string
  filename: string
}

function pdfStream(filename: string): { doc: PDFKit.PDFDocument; path: string; done: Promise<void> } {
  const path = generatedPath(filename)
  const doc = new PDFDocument({ size: 'LETTER', margins: { top: 50, bottom: 50, left: 60, right: 60 }, autoFirstPage: true })
  const stream = createWriteStream(path)
  doc.pipe(stream)
  const done = new Promise<void>((resolve, reject) => {
    stream.on('finish', resolve)
    stream.on('error', reject)
  })
  return { doc, path, done }
}

const FONTS = {
  bold: 'Helvetica-Bold',
  normal: 'Helvetica',
  oblique: 'Helvetica-Oblique',
}

function hr(doc: PDFKit.PDFDocument) {
  doc.moveTo(doc.page.margins.left, doc.y)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y)
    .strokeColor('#cccccc')
    .lineWidth(0.5)
    .stroke()
    .moveDown(0.3)
}

function safeName(s: string): string {
  return s.trim().replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
}

export function buildPdfFilename(
  type: 'resume' | 'cover_letter',
  applicantName: string,
  company: string,
  role?: string
): string {
  const namePart    = safeName(applicantName || 'Applicant')
  const companyPart = safeName(company || 'Company')
  const rolePart    = role ? `_${safeName(role)}` : ''
  const typePart    = type === 'resume' ? 'Resume' : 'Cover_Letter'
  return `${namePart}_${companyPart}${rolePart}_${typePart}.pdf`
}

export async function generateResumePDF(
  renderedText: string,
  parsedJson: ParsedDocument['parsedJson'],
  jobTitle: string,
  jobCompany: string
): Promise<GeneratedPDF> {
  const applicantName = parsedJson.name || ''
  const filename = buildPdfFilename('resume', applicantName, jobCompany, jobTitle)
  const { doc, path, done } = pdfStream(filename)

  const name = parsedJson.name || 'Your Name'
  const email = parsedJson.email || ''
  const phone = parsedJson.phone || ''
  const location = parsedJson.location || ''
  const linkedin = parsedJson.linkedin || ''
  const github = parsedJson.github || ''

  // Header
  doc.font(FONTS.bold).fontSize(18).text(name, { align: 'center' })
  const contactParts = [email, phone, location, linkedin, github].filter(Boolean)
  doc.font(FONTS.normal).fontSize(9).fillColor('#555555')
    .text(contactParts.join('  |  '), { align: 'center' })
  doc.fillColor('#000000').moveDown(0.2)
  hr(doc)

  // Tailored-for note (small, subtle)
  doc.font(FONTS.oblique).fontSize(8).fillColor('#888888')
    .text(`Tailored for: ${jobTitle} @ ${jobCompany}`, { align: 'center' })
  doc.fillColor('#000000').moveDown(0.5)

  function sectionHeader(title: string) {
    doc.font(FONTS.bold).fontSize(10).fillColor('#000000').text(title.toUpperCase())
    hr(doc)
  }

  // Education
  if (parsedJson.education.length > 0) {
    sectionHeader('Education')
    for (const e of parsedJson.education) {
      doc.font(FONTS.bold).fontSize(10).text(e.institution || e.degree, { continued: true })
      doc.font(FONTS.normal).fontSize(9).fillColor('#555555').text(`  ${e.year}${e.gpa ? '  |  GPA ' + e.gpa : ''}`, { align: 'right' })
      if (e.institution && e.degree) {
        doc.font(FONTS.normal).fontSize(9).fillColor('#333333').text(e.degree)
      }
      doc.fillColor('#000000').moveDown(0.3)
    }
  }

  // Skills
  if (parsedJson.skills.length > 0) {
    sectionHeader('Skills')
    doc.font(FONTS.normal).fontSize(9).text(parsedJson.skills.join('  ·  '))
    doc.moveDown(0.5)
  }

  // Projects
  if (parsedJson.projects.length > 0) {
    sectionHeader('Projects')
    for (const p of parsedJson.projects.slice(0, 4)) {
      doc.font(FONTS.bold).fontSize(10).text(p.name, { continued: p.technologies.length > 0 })
      if (p.technologies.length > 0) {
        doc.font(FONTS.normal).fontSize(8).fillColor('#555555').text(`  —  ${p.technologies.join(', ')}`)
      }
      doc.fillColor('#000000')
      if (p.description) {
        doc.font(FONTS.normal).fontSize(9).text(p.description.slice(0, 200))
      }
      doc.moveDown(0.3)
    }
  }

  // Experience
  if (parsedJson.experience.length > 0) {
    sectionHeader('Experience')
    for (const e of parsedJson.experience) {
      doc.font(FONTS.bold).fontSize(10).text(`${e.title}${e.company ? ' · ' + e.company : ''}`, { continued: true })
      doc.font(FONTS.normal).fontSize(8).fillColor('#555555').text(`  ${e.dates}`, { align: 'right' })
      doc.fillColor('#000000')
      for (const b of e.bullets.slice(0, 4)) {
        doc.font(FONTS.normal).fontSize(9).text(`• ${b}`, { indent: 10 })
      }
      doc.moveDown(0.3)
    }
  }

  // Fallback: raw text if sections empty
  if (parsedJson.projects.length === 0 && parsedJson.experience.length === 0 && parsedJson.education.length === 0) {
    doc.font(FONTS.normal).fontSize(9).text(renderedText.slice(0, 3000))
  }

  doc.end()
  await done
  return { path, filename }
}

export async function generateCoverLetterPDF(
  renderedText: string,
  name: string,
  jobCompany?: string,
  jobTitle?: string
): Promise<GeneratedPDF> {
  const filename = buildPdfFilename('cover_letter', name, jobCompany ?? 'Company', jobTitle)
  const { doc, path, done } = pdfStream(filename)

  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  doc.font(FONTS.bold).fontSize(12).text(name)
  doc.font(FONTS.normal).fontSize(9).fillColor('#555555').text(today)
  doc.fillColor('#000000').moveDown(1)

  // Parse the rendered text into paragraphs
  const paragraphs = renderedText
    .split(/\n{2,}/)
    .map(p => p.replace(/\n/g, ' ').trim())
    .filter(Boolean)

  // Skip the header block (name, email, date) which is already rendered
  const bodyParagraphs = paragraphs.filter(p => !p.includes('@') && !p.startsWith(name))

  for (const para of bodyParagraphs) {
    doc.font(FONTS.normal).fontSize(11).text(para, { lineGap: 2 })
    doc.moveDown(0.8)
  }

  doc.end()
  await done
  return { path, filename }
}
