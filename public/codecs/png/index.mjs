/*
 * PicSmaller-compatible PNG path:
 * ImageQuant quantizes RGBA pixels, then OxiPNG encodes and optimizes the PNG.
 * Both codecs are bundled locally in this plugin.
 */
import { createImagequantQuantizer } from '../imagequant/index.browser.mjs';
import { createOxipngOptimizer } from '../oxipng/index.browser.mjs';

const quantize = createImagequantQuantizer('client');
const optimize = createOxipngOptimizer('client');

export async function encodePng(imageData, colors, dither, extreme = false) {
  const image = {
    data: new Uint8ClampedArray(imageData.data),
    width: imageData.width,
    height: imageData.height,
  };
  const quantized = await quantize(image, { numColors: colors, dither: dither });
  const bytes = await optimize(quantized, { level: extreme ? 6 : 2 });
  return new Blob([bytes], { type: 'image/png' });
}
