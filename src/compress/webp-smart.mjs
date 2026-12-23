import { searchLossyCandidates } from './lossy-smart.mjs'

export function webpEncodeOptions(quality, method = 4) {
  return {
    quality,
    target_size: 0,
    target_PSNR: 0,
    method,
    sns_strength: 50,
    filter_strength: 60,
    filter_sharpness: 0,
    filter_type: 1,
    partitions: 0,
    segments: 4,
    pass: 1,
    show_compressed: 0,
    preprocessing: 0,
    autofilter: 0,
    partition_limit: 0,
    alpha_compression: 1,
    alpha_filtering: 1,
    alpha_quality: quality,
    lossless: 0,
    exact: 0,
    image_hint: 0,
    emulate_jpeg_size: 0,
    thread_level: 0,
    low_memory: 0,
    near_lossless: quality,
    use_delta_palette: 0,
    use_sharp_yuv: 0,
  }
}

/** Gaps versus WebP quality 85 on the fixed-quality probe. Not the JPEG gates. */
export function webpNearBaseline(candidate, baseline) {
  if (!candidate || !baseline) return false
  if (baseline.ssim - candidate.ssim > 0.0035) return false
  if (candidate.edgeError - baseline.edgeError > 1.2) return false
  if (candidate.mae - baseline.mae > 0.25) return false
  if ((candidate.blockMaeMax ?? 0) - (baseline.blockMaeMax ?? 0) > 2) return false
  if ((candidate.blockHotRatio ?? 0) - (baseline.blockHotRatio ?? 0) > 0.03) return false
  return true
}

export function searchWebpCandidates(options) {
  return searchLossyCandidates({ ...options, nearBaseline: webpNearBaseline, minQuality: 70 })
}
