/**
 * Smart mode uses the JPEG, WebP, and PNG searches that already beat the
 * fixed encoder on the measured sets. Level and custom modes keep fixed settings.
 * AVIF, stepwise resize, and the read-only advice stay off.
 */
export const rustFeatures = {
  pngOptimizer: true,
  jpegOptimizer: true,
  webpOptimizer: true,
  avifOptimizer: false,
  imageResizer: false,
  compressionAdvisor: false,
}
