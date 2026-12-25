import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFParse } from 'pdf-parse'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const fallbackPdfPath = path.join(rootDir, 'public', 'MarcoDAntonioCV.pdf')
const cvSourceUrl = 'https://raw.githubusercontent.com/marcodantonio/curriculum/main/dist/single-column/cv-en.pdf'
const outputPath = path.join(rootDir, 'worker', 'modules', 'cv-text.ts')

function normalizeText(text) {
  return (
    text
      // This file is public and goes to the model, so no phone number may reach it.
      .replace(/\s*\|?\s*\+\d[\d .()-]{7,}\d/g, '')
      .replace(/\n--\s*\d+\s+of\s+\d+\s*--\s*$/i, '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim()
  )
}

async function main() {
  let data

  try {
    const response = await fetch(cvSourceUrl, { cache: 'no-store' })
    if (!response.ok) {
      throw new Error(`Remote CV fetch failed with ${response.status} ${response.statusText}`)
    }
    data = Buffer.from(await response.arrayBuffer())
    console.log('Fetched CV PDF from remote curriculum repo.')
  } catch (error) {
    console.warn(
      `Remote CV fetch failed, falling back to local PDF: ${error instanceof Error ? error.message : String(error)}`
    )
    data = await readFile(fallbackPdfPath)
  }

  const parser = new PDFParse({ data })

  try {
    const result = await parser.getText()
    const normalizedText = normalizeText(result.text || '')
    const fileContents = `export const generatedCvText = ${JSON.stringify(normalizedText)};\n`

    await writeFile(outputPath, fileContents, 'utf8')

    console.log(`Generated ${path.relative(rootDir, outputPath)} from CV PDF source.`)
  } finally {
    await parser.destroy()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
