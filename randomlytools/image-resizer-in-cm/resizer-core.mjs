export const MAX_EDGE = 8000;
export const MAX_PIXELS = 24000000;

export function pixelDimensions(width, height, unit, dpi) {
  if (![width, height, dpi].every(Number.isFinite) || width <= 0 || height <= 0 ||
      !Number.isInteger(dpi) || dpi < 1 || dpi > 1200) {
    throw new Error('Enter positive dimensions and a whole-number DPI from 1 to 1200.');
  }
  const factors = {cm: dpi / 2.54, mm: dpi / 25.4, px: 1};
  if (!Object.hasOwn(factors, unit)) throw new Error('Choose cm, mm or pixels.');
  if (unit === 'px' && (!Number.isInteger(width) || !Number.isInteger(height))) {
    throw new Error('Pixel dimensions must be whole numbers.');
  }
  const w = Math.round(width * factors[unit]);
  const h = Math.round(height * factors[unit]);
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 ||
      w > MAX_EDGE || h > MAX_EDGE || w * h > MAX_PIXELS) {
    throw new Error('Output must be 1–8000 pixels per side and no more than 24 megapixels.');
  }
  return {width: w, height: h};
}

export function fitRect(sw, sh, dw, dh, mode) {
  if (![sw, sh, dw, dh].every(v => Number.isFinite(v) && v > 0)) throw new Error('Invalid image dimensions.');
  if (mode === 'stretch') return {x: 0, y: 0, width: dw, height: dh};
  if (mode !== 'contain' && mode !== 'cover') throw new Error('Choose a resize mode.');
  const scale = mode === 'cover' ? Math.max(dw / sw, dh / sh) : Math.min(dw / sw, dh / sh);
  const width = sw * scale, height = sh * scale;
  return {x: (dw - width) / 2, y: (dh - height) / 2, width, height};
}

function checkedDpi(dpi) {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 1200) throw new Error('Invalid DPI.');
}

export function setJpegDpi(input, dpi) {
  checkedDpi(dpi);
  const b = new Uint8Array(input);
  if (b.length < 4 || b[0] !== 255 || b[1] !== 216) throw new Error('Invalid JPEG encoding.');
  for (let i = 2; i + 4 <= b.length && b[i] === 255;) {
    const marker = b[i + 1];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 255) { i++; continue; }
    const size = (b[i + 2] << 8) | b[i + 3];
    if (size < 2 || i + 2 + size > b.length) throw new Error('Invalid JPEG segment.');
    if (marker === 0xe0 && size >= 16 && b[i + 4] === 74 && b[i + 5] === 70 &&
        b[i + 6] === 73 && b[i + 7] === 70 && b[i + 8] === 0) {
      b[i + 11] = 1;
      b[i + 12] = b[i + 14] = dpi >> 8;
      b[i + 13] = b[i + 15] = dpi & 255;
      return b;
    }
    i += 2 + size;
  }
  const app0 = Uint8Array.of(255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 2, 1,
    dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0);
  const out = new Uint8Array(b.length + app0.length);
  out.set(b.subarray(0, 2)); out.set(app0, 2); out.set(b.subarray(2), 2 + app0.length);
  return out;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function setPngDpi(input, dpi) {
  checkedDpi(dpi);
  const b = new Uint8Array(input);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (b.length < 33 || !signature.every((v, i) => b[i] === v)) throw new Error('Invalid PNG encoding.');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const p = new Uint8Array(21), pv = new DataView(p.buffer);
  pv.setUint32(0, 9); p.set([112,72,89,115],4);
  const ppm = Math.round(dpi / 0.0254);
  pv.setUint32(8, ppm); pv.setUint32(12, ppm); p[16] = 1;
  pv.setUint32(17, crc32(p.subarray(4,17)));
  const chunks = [b.subarray(0,8)];
  let pos = 8, header = false, end = false;
  while (pos + 12 <= b.length) {
    const len = dv.getUint32(pos), next = pos + 12 + len;
    if (next > b.length) throw new Error('Invalid PNG chunk.');
    const type = String.fromCharCode(...b.subarray(pos+4,pos+8));
    if (!header && (type !== 'IHDR' || len !== 13)) throw new Error('Missing PNG header.');
    if (type !== 'pHYs') chunks.push(b.subarray(pos,next));
    if (type === 'IHDR') { header = true; chunks.push(p); }
    pos = next;
    if (type === 'IEND') { end = true; break; }
  }
  if (!header || !end || pos !== b.length) throw new Error('Incomplete PNG.');
  const output = new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));
  let offset=0; for (const chunk of chunks) { output.set(chunk, offset); offset+=chunk.length; }
  return output;
}
