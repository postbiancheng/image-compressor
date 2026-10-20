/* PicSmaller-compatible MozJPEG extreme encoder, bundled locally. */
import { createMozjpegEncoder } from '../mozjpeg/index.browser.mjs';

const encode = createMozjpegEncoder('client');

export async function encodeJpeg(imageData, quality) {
  const image = {
    data: new Uint8ClampedArray(imageData.data),
    width: imageData.width,
    height: imageData.height,
  };
  const bytes = await encode(image, {
    quality: Math.round(quality * 100),
    progressive: true,
    optimize_coding: true,
    trellis_multipass: true,
    trellis_opt_zero: true,
    trellis_opt_table: true,
    trellis_loops: 3,
  });
  return new Blob([bytes], { type: 'image/jpeg' });
}
