/**
 * Standard mode uses the JPEG, WebP, and PNG searches that already beat the
 * fixed encoder on the measured sets. Custom mode keeps the controls on screen.
 * AVIF, stepwise resize, and the read-only advice stay off.
 * @type {{
 *   imageAnalyzer: boolean,
 *   qualityMetrics: boolean,
 *   pngOptimizer: boolean,
 *   jpegOptimizer: boolean,
 *   webpOptimizer: boolean,
 *   avifOptimizer: boolean,
 *   imageResizer: boolean,
 *   compressionAdvisor: boolean,
 * }}
 */
export const rustFeatures = {
  imageAnalyzer: false,
  qualityMetrics: false,
  pngOptimizer: true,
  jpegOptimizer: true,
  webpOptimizer: true,
  avifOptimizer: false,
  imageResizer: false,
  compressionAdvisor: false,
}
