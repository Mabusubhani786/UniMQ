type FileWriter = {
  write(bytes: Uint8Array): Promise<void>
  close(): Promise<void>
  abort(): Promise<void>
}
interface FileHandle {
  createWritable(): Promise<FileWriter>
}

type PickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string
  }) => Promise<FileHandle>
  showDirectoryPicker?: (options: { mode: "readwrite" }) => Promise<{
    getFileHandle(name: string, options: { create: true }): Promise<FileHandle>
  }>
}

export async function captureFile(segmentBytes: number) {
  const browser = window as PickerWindow
  let openSegment: (() => Promise<FileWriter>) | undefined
  if (segmentBytes) {
    if (!browser.showDirectoryPicker)
      throw new Error(
        "This browser cannot rotate files in a selected directory"
      )
    const directory = await browser.showDirectoryPicker({ mode: "readwrite" })
    const prefix = "unimq-" + crypto.randomUUID()
    let index = 0
    openSegment = async () => {
      const segment = String(++index).padStart(4, "0")
      const file = await directory.getFileHandle(
        `${prefix}-${segment}.ndjson`,
        { create: true }
      )
      return file.createWritable()
    }
  } else if (browser.showSaveFilePicker) {
    const file = await browser.showSaveFilePicker({
      suggestedName: "unimq-live.ndjson",
    })
    openSegment = () => file.createWritable()
  }

  let writer: FileWriter | undefined
  let segmentSize = 0
  let bytes = 0
  let savedBytes = 0
  let savedSegments = 0
  const parts: BlobPart[] = []
  async function closeSegment() {
    if (!writer) return
    const current = writer
    writer = undefined
    try {
      await current.close()
    } catch (error) {
      await current.abort().catch(() => {})
      throw error
    }
    savedBytes += segmentSize
    savedSegments++
    segmentSize = 0
  }

  return {
    get bytes() {
      return bytes
    },
    get savedSegments() {
      return savedSegments
    },
    async write(chunk: Uint8Array<ArrayBuffer>) {
      if (segmentBytes && chunk.byteLength > segmentBytes)
        throw new Error("A complete record exceeds the selected segment limit")
      if (openSegment) {
        if (segmentBytes && segmentSize + chunk.byteLength > segmentBytes)
          await closeSegment()
        writer ??= await openSegment()
        try {
          await writer.write(chunk)
        } catch (error) {
          await writer.abort().catch(() => {})
          writer = undefined
          segmentSize = 0
          throw error
        }
        segmentSize += chunk.byteLength
      } else {
        if (bytes + chunk.byteLength > 16 * 1024 * 1024)
          throw new Error("Browser export reached its 16 MiB buffer limit")
        parts.push(chunk)
      }
      bytes += chunk.byteLength
    },
    async finish() {
      await closeSegment()
      if (parts.length) {
        const href = URL.createObjectURL(
          new Blob(parts, { type: "application/x-ndjson" })
        )
        const link = document.createElement("a")
        link.href = href
        link.download = "unimq-live.ndjson"
        link.click()
        setTimeout(() => URL.revokeObjectURL(href), 1000)
        return `${bytes} bytes offered for download`
      }
      return `${savedBytes} bytes saved in ${savedSegments} files`
    },
  }
}

const maxSegment = 64 * 1024 * 1024
const maxRecord = 8 * 1024 * 1024

export async function recoverCapture(file: Blob) {
  if (file.size > maxSegment)
    throw new Error("Select one capture segment of at most 64 MiB")
  const bytes = new Uint8Array(await file.arrayBuffer())
  const decoder = new TextDecoder("utf-8", { fatal: true })
  let intact = 0
  let records = 0
  let hasEnd = false
  while (intact < bytes.length) {
    const newline = bytes.indexOf(10, intact)
    if (newline < 0 || newline - intact > maxRecord || hasEnd) break
    try {
      const row = JSON.parse(decoder.decode(bytes.subarray(intact, newline)))
      if (
        row?.type === "message" &&
        typeof row.topic === "string" &&
        typeof row.base64 === "string"
      )
        records++
      else if (row?.type === "end" && Number.isSafeInteger(row.records))
        hasEnd = true
      else break
    } catch {
      break
    }
    intact = newline + 1
  }
  return {
    content: file.slice(0, intact, "application/x-ndjson"),
    records,
    hasEnd,
    excluded: bytes.length - intact,
  }
}
