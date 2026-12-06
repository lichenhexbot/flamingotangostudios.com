// Spot — Zero-Dependency Pure JS ZIP Builder (UTF-8 safe, STORE method)
// Produces standards-compliant .zip archives 100% locally in the browser.

(function (global) {
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function toDosDateTime(date) {
    const d = date instanceof Date ? date : new Date();
    const year = Math.max(1980, d.getFullYear());
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      ((d.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((d.getMonth() + 1) & 0x0f) << 5) |
      (d.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  /**
   * Build a Uint8Array ZIP archive from an array of { name: string, data: string | Uint8Array }.
   */
  function createZipBytes(files, now = new Date()) {
    const encoder = new TextEncoder();
    const { dosTime, dosDate } = toDosDateTime(now);

    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const file of files) {
      const cleanName = String(file.name).replace(/^\/+/, '');
      const nameBytes = encoder.encode(cleanName);
      const dataBytes =
        file.data instanceof Uint8Array
          ? file.data
          : encoder.encode(String(file.data ?? ''));
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // Local file header signature
      lv.setUint16(4, 20, true);         // Version needed (2.0)
      lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
      lv.setUint16(8, 0, true);          // Compression method: 0 (STORE)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);         // Extra field length
      localHeader.set(nameBytes, 30);

      localChunks.push(localHeader, dataBytes);

      // Central Directory Header (46 bytes + filename)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // Central file header signature
      cv.setUint16(4, 20, true);         // Version made by
      cv.setUint16(6, 20, true);         // Version needed
      cv.setUint16(8, 0x0800, true);     // UTF-8 filename flag
      cv.setUint16(10, 0, true);         // Method: STORE
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);         // Extra length
      cv.setUint16(32, 0, true);         // Comment length
      cv.setUint16(34, 0, true);         // Disk number start
      cv.setUint16(36, 0, true);         // Internal attrs
      cv.setUint32(38, 0, true);         // External attrs
      cv.setUint32(42, offset, true);    // Relative offset of local header
      centralHeader.set(nameBytes, 46);

      centralChunks.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const chunk of centralChunks) centralSize += chunk.length;

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);         // EOCD signature
    ev.setUint16(4, 0, true);                  // Disk number
    ev.setUint16(6, 0, true);                  // Disk with central dir
    ev.setUint16(8, files.length, true);       // Entries on this disk
    ev.setUint16(10, files.length, true);      // Total entries
    ev.setUint32(12, centralSize, true);       // Central dir size
    ev.setUint32(16, centralOffset, true);     // Central dir offset
    ev.setUint16(20, 0, true);                 // Comment length

    const totalLen = centralOffset + centralSize + eocd.length;
    const output = new Uint8Array(totalLen);
    let pos = 0;
    for (const chunk of localChunks) {
      output.set(chunk, pos);
      pos += chunk.length;
    }
    for (const chunk of centralChunks) {
      output.set(chunk, pos);
      pos += chunk.length;
    }
    output.set(eocd, pos);

    return output;
  }

  function createZipBlob(files, now = new Date()) {
    const bytes = createZipBytes(files, now);
    return new Blob([bytes], { type: 'application/zip' });
  }

  global.SpotZip = {
    createZipBytes,
    createZipBlob
  };
})(typeof self !== 'undefined' ? self : window);
