/**
 * @param {object} opts
 * @param {string} opts.caseNumber
 * @param {string} opts.officerName
 * @param {string} opts.witnessName
 * @param {string | null | undefined} opts.sketchImageUrl
 * @param {Array<{ timeLabel: string, text: string }>} opts.transcriptLines
 */
export async function exportSessionPdf({
  caseNumber,
  officerName,
  witnessName,
  sketchImageUrl,
  transcriptLines,
}) {
  const { jsPDF } = await import('jspdf')

  const arrayBufferToBase64 = (buffer) => {
    let binary = ''
    const bytes = new Uint8Array(buffer)
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    return btoa(binary)
  }

  /**
   * @param {string} url
   * @returns {Promise<{ dataUrl: string, format: 'JPEG' | 'PNG' }>}
   */
  const fetchImageAsDataUrl = async (url) => {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (!res.ok) {
      throw new Error(`Could not fetch sketch image (${res.status})`)
    }
    const blob = await res.blob()
    const mime = (blob.type || '').toLowerCase()
    const format = mime.includes('png') ? 'PNG' : 'JPEG'
    const base64 = arrayBufferToBase64(await blob.arrayBuffer())
    const dataUrl = `data:${mime || 'image/jpeg'};base64,${base64}`
    return { dataUrl, format }
  }

  const loadImageSize = (dataUrl) =>
    new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () =>
        resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => reject(new Error('Could not read image dimensions'))
      img.src = dataUrl
    })

  const pdf = new jsPDF({ unit: 'pt', format: 'letter' })
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const margin = 48
  let y = margin

  const stamp = new Date().toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  pdf.setFont('courier', 'bold')
  pdf.setFontSize(20)
  pdf.setTextColor(0, 0, 0)
  pdf.text('VOICESKETCH', margin, y)
  y += 26

  pdf.setDrawColor(40, 40, 40)
  pdf.setLineWidth(0.5)
  pdf.line(margin, y, pageW - margin, y)
  y += 18

  const colGap = 24
  const colW = (pageW - margin * 2 - colGap) / 2
  const leftX = margin
  const rightX = margin + colW + colGap

  pdf.setFont('courier', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(0, 0, 0)

  const label = (x, yy, t) => {
    pdf.setFont('courier', 'bold')
    pdf.text(t, x, yy)
    pdf.setFont('courier', 'normal')
  }

  const printLines = (lines, x, startY, lineH) => {
    let yy = startY
    for (const ln of lines) {
      pdf.text(ln, x, yy)
      yy += lineH
    }
    return yy
  }

  let yL = y
  let yR = y

  label(leftX, yL, 'CASE NO.')
  yL += 11
  pdf.text(caseNumber, leftX, yL)
  yL += 16

  label(leftX, yL, 'OFFICER')
  yL += 11
  const officerLines = pdf.splitTextToSize(officerName, colW)
  yL = printLines(officerLines, leftX, yL, 11) + 5

  label(rightX, yR, 'WITNESS')
  yR += 11
  const witnessLines = pdf.splitTextToSize(witnessName, colW)
  yR = printLines(witnessLines, rightX, yR, 11) + 16

  label(rightX, yR, 'GENERATED')
  yR += 11
  pdf.text(stamp, rightX, yR)
  yR += 14

  y = Math.max(yL, yR) + 8

  if (sketchImageUrl?.trim()) {
    const { dataUrl, format } = await fetchImageAsDataUrl(sketchImageUrl.trim())
    const { w: natW, h: natH } = await loadImageSize(dataUrl)

    const imgW = 400
    const imgH = (natH / natW) * imgW
    const boxPad = 3

    pdf.setFont('courier', 'bold')
    pdf.setFontSize(10)
    pdf.text('COMPOSITE SKETCH', margin, y)
    y += 14

    const boxX = margin - boxPad
    const boxY = y - boxPad
    const boxW = imgW + boxPad * 2
    const boxH = imgH + boxPad * 2

    pdf.setFillColor(255, 255, 255)
    pdf.rect(boxX, boxY, boxW, boxH, 'F')

    pdf.addImage(dataUrl, format, margin, y, imgW, imgH)

    pdf.setDrawColor(120, 120, 120)
    pdf.setLineWidth(0.75)
    pdf.rect(boxX, boxY, boxW, boxH, 'S')

    y += imgH + boxPad * 2 + 28
  }

  pdf.setFont('courier', 'bold')
  pdf.setFontSize(11)
  pdf.setTextColor(0, 0, 0)
  pdf.text('TRANSCRIPT', margin, y)
  y += 16

  pdf.setFont('courier', 'normal')
  pdf.setFontSize(9)
  const lineHeight = 12
  const maxW = pageW - margin * 2

  for (const row of transcriptLines) {
    const line = `[${row.timeLabel}] ${row.text}`
    const wrapped = pdf.splitTextToSize(line, maxW)
    for (const wline of wrapped) {
      if (y > pageH - margin - 36) {
        pdf.addPage()
        y = margin
      }
      pdf.text(wline, margin, y)
      y += lineHeight
    }
  }

  pdf.setFont('courier', 'bold')
  pdf.setFontSize(10)
  pdf.setTextColor(0, 0, 0)
  pdf.text(
    'CONFIDENTIAL — LAW ENFORCEMENT USE ONLY',
    margin,
    pageH - margin,
  )

  pdf.save(`voicesketch-${caseNumber.replace(/\s+/g, '-')}.pdf`)
}
