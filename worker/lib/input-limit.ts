/** Check the declared length early and count actual bytes independently for each stream. */
export function inputLimit(maxBytes: number, contentLength: string | number | null | undefined) {
  let remaining = maxBytes

  return {
    oversized: Number(contentLength) > maxBytes,
    accept(chunk: Uint8Array) {
      remaining -= chunk.byteLength

      return remaining >= 0
    },
  }
}
