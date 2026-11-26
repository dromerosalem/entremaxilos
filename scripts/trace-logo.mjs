import {readFile, writeFile} from 'node:fs/promises';
import sharp from 'sharp';
import potrace from 'potrace';
import opentype from 'opentype.js';

const navy = '#1f2f86';
const crop = {left: 205, top: 20, width: 545, height: 550};
const margin = 12;

// Separable binary morphology: close tiny threshold gaps without redrawing contours.
function filter(mask, width, height, radius, minimum) {
  const horizontal = Buffer.alloc(mask.length);
  const result = Buffer.alloc(mask.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let value = minimum ? 255 : 0;
    for (let k = -radius; k <= radius; k++) {
      const pixel = mask[y * width + Math.max(0, Math.min(width - 1, x + k))];
      value = minimum ? Math.min(value, pixel) : Math.max(value, pixel);
    }
    horizontal[y * width + x] = value;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let value = minimum ? 255 : 0;
    for (let k = -radius; k <= radius; k++) {
      const pixel = horizontal[Math.max(0, Math.min(height - 1, y + k)) * width + x];
      value = minimum ? Math.min(value, pixel) : Math.max(value, pixel);
    }
    result[y * width + x] = value;
  }
  return result;
}
const close = (mask, radius) => filter(filter(mask, crop.width, crop.height, radius, true), crop.width, crop.height, radius, false);
const svg = (body, width, height, color = navy) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Entre Máxilos"><g fill="${color}">${body}</g></svg>\n`;

export async function traceLogo() {
  const pixels = await sharp('brand/logo-foto-original.webp').extract(crop).removeAlpha().raw().toBuffer();
  let mask = Buffer.alloc(crop.width * crop.height, 255);
  for (let i = 0; i < mask.length; i++) {
    const [r, g, b] = pixels.subarray(i * 3, i * 3 + 3);
    const x = i % crop.width, y = Math.floor(i / crop.width);
    const reflectedStroke = x >= 40 && x < 110 && y >= 375 && y < 470;
    if ((b > 1.20 * r && b > 1.18 * g && r < 110 && g < 125)
      || (reflectedStroke && b > 1.07 * r && b > 1.05 * g && r < 215 && g < 215)) mask[i] = 0;
  }
  mask = close(mask, 1);
  // A reflection crosses this stroke in the photo; close only that small region.
  const repaired = close(mask, 7);
  for (let y = 375; y < 470; y++) for (let x = 40; x < 110; x++) mask[y * crop.width + x] = repaired[y * crop.width + x];
  let left = crop.width, right = 0, top = crop.height, bottom = 0;
  for (let y = 0; y < crop.height; y++) for (let x = 0; x < crop.width; x++) if (mask[y * crop.width + x] === 0) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const width = right - left + 1 + margin * 2;
  const height = bottom - top + 1 + margin * 2;
  const bitmap = await sharp(mask, {raw: {...crop, channels: 1}})
    .extract({left, top, width: right - left + 1, height: bottom - top + 1})
    .extend({top: margin, bottom: margin, left: margin, right: margin, background: '#fff'})
    .png().toBuffer();
  const traced = await new Promise((resolve, reject) => potrace.trace(bitmap, {threshold: 128, turdSize: 12, alphaMax: 1, optTolerance: 0.35, color: navy}, (err, result) => err ? reject(err) : resolve(result)));
  const paths = [...traced.matchAll(/<path[^>]+d="([^"]+)"[^>]*\/>/g)].map(([, d]) => `<path d="${d}"/>`).join('');
  if (!paths) throw new Error('Potrace returned no monogram paths');

  const fontBytes = await readFile('node_modules/@fontsource/montserrat/files/montserrat-latin-500-normal.woff');
  // Serialize the original outline commands: the library's compact serializer can
  // emit NaN at a composite accented glyph's closing segment.
  const pathData = path => path.commands.map(command => {
    const keys = {M:['x','y'], L:['x','y'], Q:['x1','y1','x','y'], C:['x1','y1','x2','y2','x','y'], Z:[]}[command.type];
    const values = keys.map(key => {
      if (!Number.isFinite(command[key])) throw new Error('Non-finite font outline');
      return Number(command[key].toFixed(2));
    });
    return command.type + values.join(' ');
  }).join(' ');
  const font = opentype.parse(fontBytes.buffer.slice(fontBytes.byteOffset, fontBytes.byteOffset + fontBytes.byteLength));
  function outlined(text, targetWidth, x, y, size, tracking) {
    const path = font.getPath(text, 0, 0, size, {kerning: true, letterSpacing: tracking});
    const b = path.getBoundingBox();
    const scale = targetWidth / (b.x2 - b.x1);
    return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(6)}) translate(${-b.x1} ${-b.y1})"><path d="${pathData(path)}"/></g>`;
  }
  const markAt = (x, y, h) => `<g transform="translate(${x} ${y}) scale(${(h / height).toFixed(6)})">${paths}</g>`;
  const markWidth = 540 * width / height;
  const stacked = markAt((880 - markWidth) / 2, 16, 540)
    + outlined('ENTRE MÁXILOS', 800, 40, 594, 80, 0.025)
    + outlined('CIRUGÍA ORAL Y MAXILOFACIAL', 700, 90, 710, 36, 0.025);
  const horizontal = markAt(12, 12, 208)
    + outlined('ENTRE MÁXILOS', 700, 250, 60, 80, 0.025)
    + outlined('CIRUGÍA ORAL Y MAXILOFACIAL', 650, 275, 155, 36, 0.025);
  const lockups = {
    'logo.svg': svg(horizontal, 980, 232),
    'logo-white.svg': svg(horizontal, 980, 232, '#fff'),
    'logo-stacked.svg': svg(stacked, 880, 780),
    'logo-stacked-white.svg': svg(stacked, 880, 780, '#fff'),
    'logo-mark.svg': svg(paths, width, height),
    'logo-mark-white.svg': svg(paths, width, height, '#fff')
  };
  for (const [name, contents] of Object.entries(lockups)) {
    await writeFile(`public/${name}`, contents);
    await writeFile(`src/assets/img/${name}`, contents);
  }
  return svg(`<rect width="400" height="400" rx="64" fill="#f7f8fb"/><g transform="translate(32 32) scale(${(336 / Math.max(width, height)).toFixed(6)})">${paths}</g>`, 400, 400);
}
