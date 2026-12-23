import { searchLossyCandidates } from './lossy-smart.mjs'

export function avifEncodeOptions(quality) {
  return {
    quality,
    qualityAlpha: -1,
    denoiseLevel: 0,
    tileRowsLog2: 0,
    tileColsLog2: 0,
    speed: 6,
    subsample: 1,
    chromaDeltaQ: false,
    sharpness: 0,
    enableSharpYUV: false,
    enableSharpDownsampling: false,
    tune: 0,
  }
}

/** Gaps versus AVIF quality 50. Quality 40 crossed 0.004 SSIM and 2 edge MAE on text. */
export function avifNearBaseline(candidate, baseline) {
  if (!candidate || !baseline) return false
  if (baseline.ssim - candidate.ssim > 0.003) return false
  if (candidate.edgeError - baseline.edgeError > 1.4) return false
  if (candidate.mae - baseline.mae > 0.3) return false
  if ((candidate.blockMaeMax ?? 0) - (baseline.blockMaeMax ?? 0) > 1.6) return false
  if ((candidate.blockHotRatio ?? 0) - (baseline.blockHotRatio ?? 0) > 0.04) return false
  return true
}

export function searchAvifCandidates(options) {
  return searchLossyCandidates({ ...options, nearBaseline: avifNearBaseline })
}
