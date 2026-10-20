/*
 * PicSmaller-compatible PNG path:
 * ImageQuant quantizes RGBA pixels, then OxiPNG encodes and optimizes the PNG.
 * Both codecs are bundled locally in this plugin.
 */
import { createImagequantQuantizer } from '../imagequant/index.browser.mjs';
import { createOxipngOptimizer } from '../oxipng/index.browser.mjs';

const quantize = createImagequantQuantizer('client');
const optimize = createOxipngOptimizer('client');

function imageFrom(pixels, width, height) {
  return {
    data: new Uint8ClampedArray(pixels),
    width,
    height,
  };
}

export async function quantizePng(imageData, colors, dither) {
  const quantized = await quantize(imageFrom(imageData.data, imageData.width, imageData.height), { numColors: colors, dither });
  return quantized.data;
}

export async function optimisePng(pixels, width, height, level) {
  const bytes = await optimize(imageFrom(pixels, width, height), { level });
  return new Blob([bytes], { type: 'image/png' });
}

export async function encodePng(imageData, colors, dither, extreme = false) {
  const quantized = await quantizePng(imageData, colors, dither);
  return optimisePng(quantized, imageData.width, imageData.height, extreme ? 6 : 2);
}
