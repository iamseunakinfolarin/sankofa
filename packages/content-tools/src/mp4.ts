import { open } from 'node:fs/promises';

export type Mp4Info = {
  /** True when the index (moov) comes before the media data, so playback can start before the download ends. */
  fastStart: boolean;
  durationMs: number;
};

type Box = { type: string; start: number; size: number; headerSize: number };

/** Reads just enough of an MP4 file to learn its duration and whether it is "fast start". */
export async function inspectMp4(path: string): Promise<Mp4Info> {
  const file = await open(path, 'r');
  try {
    const { size: fileSize } = await file.stat();
    const boxes: Box[] = [];
    let offset = 0;
    const header = Buffer.alloc(16);
    while (offset + 8 <= fileSize) {
      await file.read(header, 0, 16, offset);
      let size = header.readUInt32BE(0);
      const type = header.toString('latin1', 4, 8);
      let headerSize = 8;
      if (size === 1) {
        size = Number(header.readBigUInt64BE(8));
        headerSize = 16;
      } else if (size === 0) {
        size = fileSize - offset;
      }
      if (size < headerSize) throw new Error('not a valid MP4 file');
      boxes.push({ type, start: offset, size, headerSize });
      offset += size;
    }

    if (boxes[0]?.type !== 'ftyp') throw new Error('not an MP4 file (no ftyp box at the start)');
    const moov = boxes.find((b) => b.type === 'moov');
    const mdat = boxes.find((b) => b.type === 'mdat');
    if (!moov || !mdat) throw new Error('MP4 file has no moov or mdat box');

    const body = Buffer.alloc(moov.size - moov.headerSize);
    await file.read(body, 0, body.length, moov.start + moov.headerSize);
    let pos = 0;
    while (pos + 8 <= body.length) {
      const size = body.readUInt32BE(pos);
      const type = body.toString('latin1', pos + 4, pos + 8);
      if (size < 8) break;
      if (type === 'mvhd') {
        const version = body.readUInt8(pos + 8);
        const timescale = version === 1 ? body.readUInt32BE(pos + 28) : body.readUInt32BE(pos + 20);
        const duration = version === 1 ? Number(body.readBigUInt64BE(pos + 32)) : body.readUInt32BE(pos + 24);
        if (timescale === 0) throw new Error('MP4 file has no timescale');
        return { fastStart: moov.start < mdat.start, durationMs: Math.round((duration / timescale) * 1000) };
      }
      pos += size;
    }
    throw new Error('MP4 file has no mvhd box');
  } finally {
    await file.close();
  }
}
