import { avifEncodeOptions } from './avif-smart.mjs'
import { usesCustomPanel } from './compression-profile.mjs'
import { jpegEncodeOptions } from './jpeg-smart.mjs'
import { webpEncodeOptions } from './webp-smart.mjs'

/** Smart and level modes use the measured encoder settings. Custom mode reads the panel. */
export function jpegOptionsForMode(mode, quality, custom = {}) {
  if (!usesCustomPanel(mode)) return jpegEncodeOptions(quality)
  const trellis = Boolean(custom.trellis)
  return {
    quality,
    baseline: false,
    arithmetic: false,
    progressive: Boolean(custom.progressive),
    optimize_coding: Boolean(custom.optimize),
    smoothing: 0,
    color_space: 3,
    quant_table: 3,
    trellis_multipass: trellis,
    trellis_opt_zero: trellis,
    trellis_opt_table: trellis,
    trellis_loops: Number(custom.trellisLoops) || 3,
    auto_subsample: true,
    chroma_subsample: 2,
    separate_chroma_quality: false,
    chroma_quality: quality,
  }
}

export function webpOptionsForMode(mode, quality, custom = {}, method) {
  if (!usesCustomPanel(mode)) return webpEncodeOptions(quality, method ?? 4)
  return {
    quality,
    target_size: 0,
    target_PSNR: 0,
    method: Number(custom.method),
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
    lossless: custom.lossless ? 1 : 0,
    exact: 0,
    image_hint: 0,
    emulate_jpeg_size: 0,
    thread_level: 0,
    low_memory: 0,
    near_lossless: quality,
    use_delta_palette: 0,
    use_sharp_yuv: custom.sharpYuv ? 1 : 0,
  }
}

export function avifOptionsForMode(mode, quality, custom = {}) {
  if (!usesCustomPanel(mode)) return avifEncodeOptions(quality)
  return {
    quality: Number(custom.quality),
    qualityAlpha: -1,
    denoiseLevel: 0,
    tileRowsLog2: 0,
    tileColsLog2: 0,
    speed: Number(custom.speed),
    subsample: 1,
    chromaDeltaQ: false,
    sharpness: 0,
    enableSharpYUV: false,
    enableSharpDownsampling: false,
    tune: 0,
  }
}
