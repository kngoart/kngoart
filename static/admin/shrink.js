// Shrinks oversized JPEGs in the browser before the admin tools upload them (Dec 3, 2026, Khánh: uploads were slow).
// Same limits as the web masters in tools/make-sizes.mjs: long edge 3840px or file 2.5 MB; JPEG quality 92.
// Colour: the pixels are processed untouched (the colour profile is taken out for decoding and put back afterwards),
// so Display P3 / Adobe RGB photos keep their colours. EXIF (incl. GPS) is dropped; rotation is applied.
// Anything unexpected → the original file is uploaded as it is.
(() => {
  const EDGE = 3840, MAX_BYTES = 2.5 * 1024 * 1024, QUALITY = 0.92;

  // JPEG header: size, number of colour channels, and where the segments are
  function parse(b) {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    const segs = []; let i = 2, w = 0, h = 0, channels = 0;
    while (i + 4 <= b.length && b[i] === 0xff) {
      const m = b[i + 1];
      if (m === 0xda) break;                                    // picture data starts
      if (m === 0xff) { i++; continue; }
      const end = i + 2 + (b[i + 2] << 8 | b[i + 3]);
      const icc = m === 0xe2 && String.fromCharCode(...b.subarray(i + 4, i + 15)) === 'ICC_PROFILE';
      segs.push({ m, start: i, end, icc });
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = b[i + 5] << 8 | b[i + 6]; w = b[i + 7] << 8 | b[i + 8]; channels = b[i + 9]; }
      i = end;
    }
    return { segs, w, h, channels };
  }

  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const draw = (src, w, h) => {
    const c = canvasOf(w, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    return c;
  };
  const toJpeg = (c) => new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error('no image')), 'image/jpeg', QUALITY));
  const sample = (img) => { const c = draw(img, 24, 24), d = c.getContext('2d').getImageData(0, 0, 24, 24).data; c.width = 0; return d; };

  // Some privacy settings blank or scramble what a page reads back from a canvas: never upload that
  let canvasOk;
  const checkCanvas = () => canvasOk ||= (async () => {
    const c = canvasOf(16, 16), x = c.getContext('2d');
    x.fillStyle = 'rgb(200,60,20)'; x.fillRect(0, 0, 16, 16);
    const d = sample(await createImageBitmap(await toJpeg(c)));
    return Math.abs(d[0] - 200) < 12 && Math.abs(d[1] - 60) < 12 && Math.abs(d[2] - 20) < 12;
  })().catch(() => false);

  async function shrink(file) {
    if (!/\.jpe?g$/i.test(file.name)) return file;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = parse(bytes);
    if (!info || info.channels !== 3 || (Math.max(info.w, info.h) <= EDGE && file.size <= MAX_BYTES)) return file;
    if (!await checkCanvas()) return file;

    const icc = info.segs.filter((s) => s.icc);
    let from = 0; const parts = [];
    icc.forEach((s) => { parts.push(bytes.subarray(from, s.start)); from = s.end; });
    parts.push(bytes.subarray(from));
    const bitmap = await createImageBitmap(new Blob(parts, { type: 'image/jpeg' }), { imageOrientation: 'from-image' });

    const scale = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
    let src = bitmap;
    // halve first when the photo is far bigger (sharper than one big step); 16M pixels is the iPhone canvas limit
    while (src.width / 2 > w && (src.width / 2) * (src.height / 2) < 16e6) src = draw(src, Math.round(src.width / 2), Math.round(src.height / 2));
    const out = draw(src, w, h);
    const jpeg = new Uint8Array(await (await toJpeg(out)).arrayBuffer());
    const before = sample(bitmap), after = sample(await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' })));
    bitmap.close(); if (src !== bitmap) src.width = 0; out.width = 0;
    let diff = 0; for (let i = 0; i < before.length; i++) diff += Math.abs(before[i] - after[i]);
    if (diff / before.length > 10) return file;               // doesn't look like the same picture

    // the browser's own profile (if it added one) out, the photo's in
    const mine = parse(jpeg);
    if (!mine) return file;
    const keep = []; let at = 2;
    mine.segs.filter((s) => s.icc).forEach((s) => { keep.push(jpeg.subarray(at, s.start)); at = s.end; });
    keep.push(jpeg.subarray(at));
    const result = new File([jpeg.subarray(0, 2), ...icc.map((s) => bytes.subarray(s.start, s.end)), ...keep], file.name, { type: 'image/jpeg', lastModified: file.lastModified });
    return result.size < file.size * 0.9 ? result : file;
  }

  // one photo at a time: decoding several camera files at once can run a phone out of memory
  let queue = Promise.resolve();
  window.knShrink = (file) => { const job = queue.then(() => shrink(file).catch(() => file)); queue = job; return job; };
})();
