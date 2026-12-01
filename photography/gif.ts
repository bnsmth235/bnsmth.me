import { gifLimits } from './photos.ts'

type GifBlock = { start: number; end: number; extension?: number; application?: string }

function subBlocksEnd(bytes: Uint8Array, offset: number) {
  while (offset < bytes.length) {
    const length = bytes[offset++]
    if (!length) return offset
    offset += length
  }
}

function colorTableLength(flags: number) {
  return flags & 0x80 ? 3 * (2 << (flags & 7)) : 0
}

function walkGif(buffer: ArrayBuffer, visit: (block: GifBlock) => void) {
  if (buffer.byteLength < 14) return
  const bytes = new Uint8Array(buffer)
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length))
  const signature = text(0, 6)
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return
  const data = new DataView(buffer)
  const width = data.getUint16(6, true)
  const height = data.getUint16(8, true)
  if (!width || !height || Math.max(width, height) > gifLimits.pixels) return

  let offset = 13 + colorTableLength(bytes[10])
  if (offset >= bytes.length) return
  visit({ start: 0, end: offset })
  let hasFrame = false

  while (offset < bytes.length) {
    const block = bytes[offset]
    if (block === 0x3b) {
      if (!hasFrame) return
      visit({ start: offset, end: offset + 1 })
      return { width, height }
    }

    let end: number | undefined
    let extension: number | undefined
    let application: string | undefined
    if (block === 0x2c && offset + 10 < bytes.length) {
      const left = data.getUint16(offset + 1, true)
      const top = data.getUint16(offset + 3, true)
      const frameWidth = data.getUint16(offset + 5, true)
      const frameHeight = data.getUint16(offset + 7, true)
      if (!frameWidth || !frameHeight || left + frameWidth > width || top + frameHeight > height) return
      const codeSize = offset + 10 + colorTableLength(bytes[offset + 9])
      if (bytes[codeSize] < 2 || bytes[codeSize] > 8 || !bytes[codeSize + 1]) return
      end = subBlocksEnd(bytes, codeSize + 1)
      hasFrame = true
    } else if (block === 0x21) {
      extension = bytes[offset + 1]
      end = subBlocksEnd(bytes, offset + 2)
      if (extension === 0xff && bytes[offset + 2] === 11) application = text(offset + 3, 11)
    }
    if (end === undefined) return
    visit({ start: offset, end, extension, application })
    offset = end
  }
}

export function sanitizeGif(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  const output = new Uint8Array(bytes.length)
  let written = 0
  const size = walkGif(buffer, ({ start, end, extension, application }) => {
    // Keep rendering controls and loop counts while dropping comments and application metadata.
    if (extension !== undefined && extension !== 0xf9 && extension !== 0x01
      && application !== 'NETSCAPE2.0' && application !== 'ANIMEXTS1.0') return
    output.set(bytes.subarray(start, end), written)
    written += end - start
  })
  return size && { ...size, buffer: output.buffer.slice(0, written) }
}

export function readGifXmp(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  let packet: string | undefined
  const size = walkGif(buffer, ({ start, end, application }) => {
    if (application !== 'XMP DataXMP' || packet) return
    const packetStart = start + 14
    // Adobe GIF XMP stores raw UTF-8 before a 258-byte trailer, including the block terminator.
    const packetEnd = end - 258
    if (packetEnd <= packetStart || bytes[packetEnd] !== 1 || bytes[packetEnd + 1] !== 255) return
    packet = new TextDecoder().decode(bytes.subarray(packetStart, packetEnd))
  })
  return size ? packet : undefined
}
