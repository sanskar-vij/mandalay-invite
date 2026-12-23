const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SRC_DIR = path.join(__dirname, '..', 'assets');
const OUT_DIR = path.join(__dirname, '..', 'public', 'assets_clean');
fs.mkdirSync(OUT_DIR, { recursive: true });

// CRC32 table for valid PNG writing
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf), 0);
  return Buffer.concat([len, t, data, crc]);
}

function readPng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8, w = 0, h = 0, idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    if (type === 'IHDR') {
      w = buf.readUInt32BE(pos + 8);
      h = buf.readUInt32BE(pos + 12);
    } else if (type === 'IDAT') {
      idats.push(buf.subarray(pos + 8, pos + 8 + len));
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const bpp = 4, stride = w * bpp;
  const rgba = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      let v = raw[src + x];
      const a = x >= bpp ? rgba[dst + x - bpp] : 0;
      const b = y > 0 ? rgba[dst - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? rgba[dst - stride + x - bpp] : 0;
      if (ft === 1) v = (v + a) & 0xff;
      else if (ft === 2) v = (v + b) & 0xff;
      else if (ft === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 0xff;
      }
      rgba[dst + x] = v;
    }
  }
  return { w, h, rgba };
}

function writePng(filePath, w, h, rgba) {
  const stride = w * 4;
  // Sub filter (type 1) compresses cleaner & fast
  const raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    const rowOff = y * stride;
    const outOff = y * (stride + 1);
    raw[outOff] = 1;
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[rowOff + x - 4] : 0;
      raw[outOff + 1 + x] = (rgba[rowOff + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const compressed = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  fs.writeFileSync(filePath, Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]));
}

function downscaleRgba(srcW, srcH, src, maxDim) {
  if (Math.max(srcW, srcH) <= maxDim) return { w: srcW, h: srcH, rgba: src };
  const scale = maxDim / Math.max(srcW, srcH);
  const w = Math.round(srcW * scale);
  const h = Math.round(srcH * scale);
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy0 = (y / h) * srcH;
    const sy1 = Math.min(srcH - 1, Math.floor(sy0));
    const sy2 = Math.min(srcH - 1, sy1 + 1);
    const fy = sy0 - sy1;
    for (let x = 0; x < w; x++) {
      const sx0 = (x / w) * srcW;
      const sx1 = Math.min(srcW - 1, Math.floor(sx0));
      const sx2 = Math.min(srcW - 1, sx1 + 1);
      const fx = sx0 - sx1;
      const i00 = (sy1 * srcW + sx1) * 4;
      const i10 = (sy1 * srcW + sx2) * 4;
      const i01 = (sy2 * srcW + sx1) * 4;
      const i11 = (sy2 * srcW + sx2) * 4;
      const out = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
        const bot = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
        rgba[out + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return { w, h, rgba };
}

function cropRgba(w, h, rgba, x0, y0, x1, y1) {
  const cw = Math.max(1, x1 - x0 + 1);
  const ch = Math.max(1, y1 - y0 + 1);
  const out = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const srcOff = ((y0 + y) * w + x0) * 4;
    rgba.copy(out, y * cw * 4, srcOff, srcOff + cw * 4);
  }
  return { w: cw, h: ch, rgba: out };
}

function getAlphaBbox(w, h, rgba, threshold = 10, pad = 6) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
  return {
    x0: Math.max(0, minX - pad),
    y0: Math.max(0, minY - pad),
    x1: Math.min(w - 1, maxX + pad),
    y1: Math.min(h - 1, maxY + pad)
  };
}

// Clear Gemini sparkle on transparent images safely:
// mode 'box' clears any low-saturation or sparse pixels in the sparkle zone,
// mode 'monochrome' clears only grey/desaturated pixels in sparkle zone (safe near colorful dresses!)
function clearSparkleTransparent(w, h, rgba, mode = 'monochrome') {
  const sx0 = Math.floor(w * 0.80);
  const sx1 = Math.floor(w * 0.96);
  const sy0 = Math.floor(h * 0.78);
  const sy1 = Math.floor(h * 0.94);
  for (let y = sy0; y <= sy1 && y < h; y++) {
    for (let x = sx0; x <= sx1 && x < w; x++) {
      const i = (y * w + x) * 4;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], a = rgba[i + 3];
      if (a === 0) continue;
      if (mode === 'box') {
        rgba[i + 3] = 0;
      } else {
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        if (sat < 24 && (lum > 140 || a < 210)) {
          rgba[i + 3] = 0;
        }
      }
    }
  }
}

// Clone-patch sparkle on opaque 1530x2720 / 2720x1530 textures cleanly with smooth feathered edges
function patchSparkleOpaque(w, h, rgba) {
  const bx0 = Math.floor(w * 0.82);
  const bx1 = Math.floor(w * 0.94);
  const by0 = Math.floor(h * 0.82);
  const by1 = Math.floor(h * 0.94);
  const shiftX = Math.floor(w * 0.16);
  const feather = 24;
  for (let y = by0; y <= by1 && y < h; y++) {
    for (let x = bx0; x <= bx1 && x < w; x++) {
      const dx = Math.min(x - bx0, bx1 - x);
      const dy = Math.min(y - by0, by1 - y);
      const t = Math.min(1, Math.min(dx, dy) / feather);
      const dst = (y * w + x) * 4;
      const src = (y * w + (x - shiftX)) * 4;
      for (let c = 0; c < 3; c++) {
        rgba[dst + c] = Math.round(rgba[dst + c] * (1 - t) + rgba[src + c] * t);
      }
    }
  }
}

// Flood-fill white exterior to transparent (with smooth anti-aliased fringe)
function floodClearWhite(w, h, rgba, seeds, thresh = 242) {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  for (const [sx, sy] of seeds) {
    if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
    const idx = sy * w + sx;
    if (!visited[idx]) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  }
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w, y = (idx - x) / w;
    const pi = idx * 4;
    const minC = Math.min(rgba[pi], rgba[pi + 1], rgba[pi + 2]);
    if (minC >= thresh) {
      rgba[pi + 3] = 0;
      const nbrs = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1
      ];
      for (const n of nbrs) {
        if (n >= 0 && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    } else if (minC >= 210 && Math.max(rgba[pi], rgba[pi + 1], rgba[pi + 2]) - minC < 20) {
      // Soft AA edge transition
      const alpha = Math.max(0, Math.min(255, Math.round((thresh - minC) * (255 / (thresh - 210)))));
      rgba[pi + 3] = Math.min(rgba[pi + 3], alpha);
    }
  }
}

function processStandardTransparent(srcName, outName, { crop = true, maxDim = 1400, sparkleMode = 'monochrome', flipX = false } = {}) {
  const { w, h, rgba } = readPng(path.join(SRC_DIR, srcName));
  if (sparkleMode !== 'none') clearSparkleTransparent(w, h, rgba, sparkleMode);
  let res = { w, h, rgba };
  if (crop) {
    const b = getAlphaBbox(w, h, rgba, 12, 6);
    res = cropRgba(w, h, rgba, b.x0, b.y0, b.x1, b.y1);
  }
  if (flipX) {
    const flipped = Buffer.alloc(res.w * res.h * 4);
    for (let y = 0; y < res.h; y++) {
      for (let x = 0; x < res.w; x++) {
        const s = (y * res.w + x) * 4;
        const d = (y * res.w + (res.w - 1 - x)) * 4;
        flipped[d] = res.rgba[s]; flipped[d + 1] = res.rgba[s + 1];
        flipped[d + 2] = res.rgba[s + 2]; flipped[d + 3] = res.rgba[s + 3];
      }
    }
    res.rgba = flipped;
  }
  res = downscaleRgba(res.w, res.h, res.rgba, maxDim);
  writePng(path.join(OUT_DIR, outName), res.w, res.h, res.rgba);
  console.log(`-> ${outName} (${res.w}x${res.h})`);
}

function processTexture(srcName, outName, { maxDim = 1600, patch = true } = {}) {
  const { w, h, rgba } = readPng(path.join(SRC_DIR, srcName));
  if (patch) patchSparkleOpaque(w, h, rgba);
  const res = downscaleRgba(w, h, rgba, maxDim);
  writePng(path.join(OUT_DIR, outName), res.w, res.h, res.rgba);
  console.log(`-> ${outName} (${res.w}x${res.h})`);
}

console.log('Processing assets into assets_clean/ ...');

// 1. Backgrounds & Sky & Borders
processTexture('Extract_ivory_paper_texture_back\u2026_b11fa77b.png', 'paper-bg.png', { maxDim: 1600, patch: true });
processTexture('Extracting_dark_teal_night_sky_5432381f.png', 'night-sky.png', { maxDim: 1600, patch: true });
processTexture('Recreate_daytime_sky_watercolor_\u2026_f5a2550d.png', 'daytime-sky.png', { maxDim: 1400, patch: true });
processTexture('Extracting_Mandalay_mountain_lan\u2026_1fb6794b.png', 'mandalay-mountain.png', { maxDim: 1400, patch: true });
processTexture('Recreate_illuminated_mountain_la\u2026_6177822e.png', 'night-mandalay.png', { maxDim: 1400, patch: true });
processTexture('Recreating_lake_with_water_refle\u2026_c80ae2d5.png', 'lake-water.png', { maxDim: 1400, patch: true });
processStandardTransparent('Extract_watercolor_clouds_06145845.png', 'clouds.png', { crop: false, maxDim: 1400, sparkleMode: 'monochrome' });
processStandardTransparent('Recreate_golden_rectangular_border_6372392e.png', 'panel-border.png', { crop: true, maxDim: 1800, sparkleMode: 'monochrome' });

// 2. Vines, Corners & Dividers
processStandardTransparent('Extracting_top_floral_vine_water\u2026_5e4682b4.png', 'top-arch-vine.png', { crop: true, maxDim: 1400, sparkleMode: 'box' });
processStandardTransparent('Extracting_floral_vine_illustration_6b1baaba.png', 'vine-left.png', { crop: false, maxDim: 1600, sparkleMode: 'box' });
processStandardTransparent('Extracting_floral_vine_illustration_63b059a2.png', 'vine-right.png', { crop: false, maxDim: 1600, sparkleMode: 'monochrome' });

// Tightly cropped vertical stem segments from vine-left & vine-right (preserving 1:1 painted scale)
{
  const vl = readPng(path.join(OUT_DIR, 'vine-left.png'));
  const vlCrop = cropRgba(vl.w, vl.h, vl.rgba, 0, 50, Math.min(vl.w - 1, 240), vl.h - 1);
  writePng(path.join(OUT_DIR, 'vine-left-stem.png'), vlCrop.w, vlCrop.h, vlCrop.rgba);
  console.log(`-> vine-left-stem.png (${vlCrop.w}x${vlCrop.h})`);

  const vr = readPng(path.join(OUT_DIR, 'vine-right.png'));
  const vrCrop = cropRgba(vr.w, vr.h, vr.rgba, 570, 240, Math.min(vr.w - 1, 896), vr.h - 1);
  writePng(path.join(OUT_DIR, 'vine-right-stem.png'), vrCrop.w, vrCrop.h, vrCrop.rgba);
  console.log(`-> vine-right-stem.png (${vrCrop.w}x${vrCrop.h})`);
}
processStandardTransparent('Isolate_watercolor_floral_corner_b2e96fab.png', 'corner-tl.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });
processStandardTransparent('Extracting_floral_corner_graphic_7df6a5d2.png', 'corner-tr.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });

// Clean versions of top-left & top-right corners (with hanging bead ornaments removed for Panels 3, 4, 5)
{
  const tl = readPng(path.join(OUT_DIR, 'corner-tl.png'));
  for (let y = 252; y <= 628 && y < tl.h; y++) {
    for (let x = 200; x <= 286 && x < tl.w; x++) {
      // Preserve warm gold/green stem curve near y=252..275 if above petal bottom, clear beads below
      if (y > 265 || x > 224) tl.rgba[(y * tl.w + x) * 4 + 3] = 0;
    }
  }
  writePng(path.join(OUT_DIR, 'corner-tl-clean.png'), tl.w, tl.h, tl.rgba);
  console.log(`-> corner-tl-clean.png (${tl.w}x${tl.h})`);

  const tr = readPng(path.join(OUT_DIR, 'corner-tr.png'));
  for (let y = 148; y <= 360 && y < tr.h; y++) {
    for (let x = 588; x <= 692 && x < tr.w; x++) {
      // keep upper green stem leaf above y=162 at left side
      if (y > 160 || x < 622) tr.rgba[(y * tr.w + x) * 4 + 3] = 0;
    }
  }
  for (let y = 188; y <= 465 && y < tr.h; y++) {
    for (let x = 708; x <= 786 && x < tr.w; x++) {
      if (y > 205 || x < 740) tr.rgba[(y * tr.w + x) * 4 + 3] = 0;
    }
  }
  writePng(path.join(OUT_DIR, 'corner-tr-clean.png'), tr.w, tr.h, tr.rgba);
  console.log(`-> corner-tr-clean.png (${tr.w}x${tr.h})`);
}
processStandardTransparent('Extracting_bottom-left_floral_co\u2026_06200531.png', 'corner-bl.png', { crop: true, maxDim: 1200, sparkleMode: 'monochrome' });
processStandardTransparent('Extracting_floral_corner_graphic_6f99ab1f.png', 'corner-br.png', { crop: true, maxDim: 1200, sparkleMode: 'none' });
processStandardTransparent('Isolate_pink_bead_ornaments_wate\u2026_2d559733.png', 'bead-ornaments.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Extracting_hanging_pearl_strings_eb3e2b06.png', 'pearl-strings.png', { crop: true, maxDim: 1200, sparkleMode: 'box' });
processStandardTransparent('Isolate_decorative_lotus_divider\u2026_2c0feb4c.png', 'lotus-divider.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Extract_golden_horizontal_divider_40444ea0.png', 'gold-divider.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolating_pink_lotus_flower_50ec8de4.png', 'pink-lotus.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Isolate_pink_lotus_bud_watercolor_6d1ba5df.png', 'lotus-bud.png', { crop: true, maxDim: 700, sparkleMode: 'box' });
processStandardTransparent('Isolate_lotus_leaf_watercolor_a7df1b50.png', 'lotus-leaf.png', { crop: true, maxDim: 800, sparkleMode: 'box' });
processStandardTransparent('Isolate_yellow_marigold_flowers_4063861b.png', 'marigold-flowers.png', { crop: true, maxDim: 900, sparkleMode: 'monochrome' });

// 3. Monogram & Landmarks & Botanicals
processStandardTransparent('Isolate_wedding_monogram_waterco\u2026_0b6e7b3b.png', 'monogram.png', { crop: true, maxDim: 1200, sparkleMode: 'monochrome' });
processStandardTransparent('Extract_isolated_golden_pagoda_w\u2026_301bc1ef.png', 'golden-pagoda.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });
processStandardTransparent('Extracting_white_pagoda_watercolor_be874e16.png', 'white-pagoda.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Recreating_traditional_Burmese_t\u2026_fec36cfe.png', 'burmese-temple.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });
processStandardTransparent('Isolating_watercolor_hotel_building_0f101af4.png', 'hotel.png', { crop: true, maxDim: 1200, sparkleMode: 'monochrome' });
processStandardTransparent('Recreating_traditional_wooden_bo\u2026_dac88abc.png', 'wooden-boat.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolate_flowering_trees_from_image_c5848f90.png', 'flowering-trees.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolate_green_foliage_cluster_wa\u2026_b4dc4abc.png', 'foliage.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Extracting_pink_flowering_branches_a060a374.png', 'pink-branches.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Isolate_peacock_watercolor_painting_0eb970a6.png', 'peacock.png', { crop: true, maxDim: 900, sparkleMode: 'monochrome' });
processStandardTransparent('Extracting_lakeside_rocks_waterc\u2026_0b149887.png', 'lakeside-rocks.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });

// 4. Panel 2 (Sangeet), Panel 3 (Haldi), Panel 4 (Wedding Mandap)
processStandardTransparent('Isolating_floral_pavilion_waterc\u2026_8bf4d935.png', 'floral-pavilion.png', { crop: true, maxDim: 1300, sparkleMode: 'box' });
processStandardTransparent('Isolating_decorative_terrace_rai\u2026_44cea984.png', 'terrace-railing.png', { crop: true, maxDim: 1300, sparkleMode: 'box' });
processStandardTransparent('Extract_golden_hanging_lantern_i\u2026_4c33f89a.png', 'hanging-lantern.png', { crop: true, maxDim: 700, sparkleMode: 'box' });
processStandardTransparent('Extract_golden_floor_lantern_9dc870ef.png', 'floor-lantern.png', { crop: true, maxDim: 700, sparkleMode: 'box' });
processStandardTransparent('Extract_decorative_carpet_from_page_fec1a9c8.png', 'carpet.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });
processStandardTransparent('Extract_embroidered_cushions_fro\u2026_1eaada70.png', 'cushions.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Isolating_traditional_sitar_wate\u2026_e3cf4676.png', 'sitar.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Extracting_isolated_watercolor_t\u2026_166bf701.png', 'tabla.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Extract_watercolor_lotus_bowl_65cf7e6d.png', 'lotus-bowl.png', { crop: true, maxDim: 800, sparkleMode: 'box' });
processStandardTransparent('Extracting_dancing_groom_waterco\u2026_ce8515c5.png', 'dancing-groom.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolate_dancing_bride_watercolor\u2026_a652d65b.png', 'dancing-bride.png', { crop: true, maxDim: 1000, sparkleMode: 'monochrome' });

processStandardTransparent('Isolate_marigold-decorated_tree_\u2026_eb3493c6.png', 'marigold-tree.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });
processStandardTransparent('Extracting_hanging_marigold_garl\u2026_98a2fc65.png', 'marigold-garlands.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });
processStandardTransparent('Extracting_white_flower_garlands\u2026_57334512.png', 'white-garlands.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });
processStandardTransparent('Extract_ceremonial_seating_bench\u2026_38aec28b.png', 'bench-left.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolate_ceremonial_seating_bench\u2026_b01c3831.png', 'bench-right.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Extract_floral_ceremonial_umbrel\u2026_7faae108.png', 'umbrella.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Extracting_floral_planter_illust\u2026_26e112b3.png', 'floral-planter.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Extract_brass_haldi_bowl_79c23933.png', 'brass-haldi-bowl.png', { crop: true, maxDim: 900, sparkleMode: 'box' });
processStandardTransparent('Isolating_small_brass_haldi_bowl_7502e24f.png', 'small-haldi-bowl.png', { crop: true, maxDim: 700, sparkleMode: 'box' });
processStandardTransparent('Isolate_watercolor_marigold_petals_010a2db5.png', 'marigold-petals.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });

processStandardTransparent('Recreate_floral_wedding_mandap_ecac52ef.png', 'wedding-mandap.png', { crop: true, maxDim: 1300, sparkleMode: 'monochrome' });
processStandardTransparent('Isolate_wedding_staircase_waterc\u2026_c8570411.png', 'wedding-staircase.png', { crop: true, maxDim: 1400, sparkleMode: 'monochrome' });
processStandardTransparent('Extract_watercolor_wedding_aisle_ca49e8c5.png', 'wedding-aisle.png', { crop: true, maxDim: 1100, sparkleMode: 'monochrome' });
processStandardTransparent('Extract_groom_from_wedding_image_2ee532a0.png', 'groom.png', { crop: true, maxDim: 1000, sparkleMode: 'box' });
processStandardTransparent('Isolate_bride_in_wedding_attire_5643e7e8.png', 'bride.png', { crop: true, maxDim: 1000, sparkleMode: 'monochrome' });
processStandardTransparent('Recreating_brass_standing_lamp_w\u2026_3befd80c.png', 'standing-lamp.png', { crop: true, maxDim: 800, sparkleMode: 'box' });

// 5. Special: Lotus pond bottom foreground (crop y=645..1529 and feather cream sky above horizon)
{
  const { w, h, rgba } = readPng(path.join(SRC_DIR, 'Extracting_lotus_pond_foreground\u2026_0c322fa0.png'));
  const cropped = cropRgba(w, h, rgba, 0, 645, w - 1, h - 1);
  // Make upper cream sky/horizon transparently feathered so it blends cleanly onto textured paper
  for (let y = 0; y < cropped.h; y++) {
    for (let x = 0; x < cropped.w; x++) {
      const i = (y * cropped.w + x) * 4;
      const r = cropped.rgba[i], g = cropped.rgba[i + 1], b = cropped.rgba[i + 2];
      if (y < 420) {
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        // Pale cream or faint grey sky clouds above the pond/bushes
        if (lum > 205 && sat < 35) {
          const dist = Math.max(0, 244 - Math.min(r, g, b));
          const painted = Math.min(1, dist / 35);
          const vFade = Math.max(0, Math.min(1, (y - 180) / 240));
          const alpha = y < 140 ? Math.round(255 * painted * 0.45) : Math.round(255 * Math.min(1, painted + vFade));
          if (lum > 228 && sat < 24 && y < 280) {
            cropped.rgba[i + 3] = 0;
          } else {
            cropped.rgba[i + 3] = Math.min(255, alpha);
          }
        }
      }
    }
  }
  const res = downscaleRgba(cropped.w, cropped.h, cropped.rgba, 1400);
  writePng(path.join(OUT_DIR, 'lotus-pond.png'), res.w, res.h, res.rgba);
  console.log(`-> lotus-pond.png (${res.w}x${res.h})`);
}

// 6. Special: Antique Gold Photo Frame (white outer & inner -> transparent!)
{
  const { w, h, rgba } = readPng(path.join(SRC_DIR, 'Extracting_antique_gold_frame_e399fdb7.png'));
  floodClearWhite(w, h, rgba, [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [Math.floor(w / 2), Math.floor(h / 2)]], 240);
  clearSparkleTransparent(w, h, rgba, 'box');
  const b = getAlphaBbox(w, h, rgba, 15, 2);
  const res = cropRgba(w, h, rgba, b.x0, b.y0, b.x1, b.y1);
  writePng(path.join(OUT_DIR, 'gold-frame.png'), res.w, res.h, res.rgba);
  console.log(`-> gold-frame.png (${res.w}x${res.h})`);
}

// 7. Special: Countdown Card (white outer -> transparent, clean inner bottom-right diamond)
{
  const { w, h, rgba } = readPng(path.join(SRC_DIR, 'Extract_countdown_number_card_d9b58cb3.png'));
  floodClearWhite(w, h, rgba, [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]], 246);
  // Smooth the faint inner diamond at bottom-right inside card cream [800..875, 795..875] using neighboring cream
  for (let y = 795; y <= 875; y++) {
    for (let x = 800; x <= 875; x++) {
      const i = (y * w + x) * 4;
      // Only patch very pale cream/white pixels inside the card (not the gold border lines!)
      if (rgba[i + 3] > 0 && rgba[i] > 235 && rgba[i + 1] > 230 && rgba[i + 2] > 215) {
        const ref = (y * w + 750) * 4;
        rgba[i] = rgba[ref]; rgba[i + 1] = rgba[ref + 1]; rgba[i + 2] = rgba[ref + 2];
      }
    }
  }
  const b = getAlphaBbox(w, h, rgba, 15, 2);
  const res = cropRgba(w, h, rgba, b.x0, b.y0, b.x1, b.y1);
  writePng(path.join(OUT_DIR, 'countdown-card.png'), res.w, res.h, res.rgba);
  console.log(`-> countdown-card.png (${res.w}x${res.h})`);
}

// 8. Special: Game Card & Maroon Action Button & Thumbnails
processStandardTransparent('Recreating_decorative_game_card_\u2026_f792d650.png', 'game-card.png', { crop: true, maxDim: 1100, sparkleMode: 'box' });
processStandardTransparent('Extracting_maroon_action_button_c2a4fd15.png', 'maroon-btn.png', { crop: true, maxDim: 900, sparkleMode: 'box' });

{
  // Puzzle thumbnail: remove protruding bottom-right diamond below rounded puzzle card edge
  const { w, h, rgba } = readPng(path.join(SRC_DIR, 'Isolating_Mandalay_puzzle_thumbnail_cfaf70a3.png'));
  // Looking at bbox [236,362..1818,1774], the actual square card stops cleanly around y=1692!
  for (let y = 1692; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const sat = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) - Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
      if (sat < 16 || y > 1700) rgba[i + 3] = 0;
    }
  }
  const b = getAlphaBbox(w, h, rgba, 20, 4);
  const cropped = cropRgba(w, h, rgba, b.x0, b.y0, b.x1, b.y1);
  const res = downscaleRgba(cropped.w, cropped.h, cropped.rgba, 900);
  writePng(path.join(OUT_DIR, 'puzzle-thumb.png'), res.w, res.h, res.rgba);
  console.log(`-> puzzle-thumb.png (${res.w}x${res.h})`);
}

{
  // Tic-tac-toe thumbnail: strip faint drop shadow alpha (<80) and crop tightly to rounded card!
  const { w, h, rgba } = readPng(path.join(SRC_DIR, 'Recreate_tic-tac-toe_game_thumbnail_12c03b33.png'));
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 80) rgba[i] = 0;
  }
  const b = getAlphaBbox(w, h, rgba, 120, 2);
  const cropped = cropRgba(w, h, rgba, b.x0, b.y0, b.x1, b.y1);
  const res = downscaleRgba(cropped.w, cropped.h, cropped.rgba, 900);
  writePng(path.join(OUT_DIR, 'tictactoe-thumb.png'), res.w, res.h, res.rgba);
  console.log(`-> tictactoe-thumb.png (${res.w}x${res.h})`);
}

// 9. Gallery 9 Photos (clean downscale to crisp 800px max)
const galleryPhotos = [
  ['Extracting_couple_portrait_photo\u2026_a59381c5.png', 'photo-1.png'],
  ['Recreating_Mandalay_temple_lands\u2026_291b99e6.png', 'photo-2.png'],
  ['Extract_dancing_couple_photograph_f0fb8b40.png', 'photo-3.png'],
  ['Extracting_couple_holding_hands_\u2026_611fda38.png', 'photo-4.png'],
  ['Extract_seated_couple_photograph_823953f0.png', 'photo-5.png'],
  ['Recreate_lotus_lake_photograph_e8376ff1.png', 'photo-6.png'],
  ['Extracting_hanging_golden_lanter\u2026_9fc684bc.png', 'photo-7.png'],
  ['Extract_wedding_floral_decoratio\u2026_9dc2bfd6.png', 'photo-8.png'],
  ['Extract_couple_facing_lake_photo_d15706a0.png', 'photo-9.png']
];
for (const [src, dst] of galleryPhotos) {
  processTexture(src, dst, { maxDim: 800, patch: false });
}

console.log('Done! All assets cleaned.');
