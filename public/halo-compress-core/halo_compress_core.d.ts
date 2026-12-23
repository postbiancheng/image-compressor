/* tslint:disable */
/* eslint-disable */

export class AdviceView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    format: string;
    quality: number;
}

export class AnalysisView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    colorCountEstimate: number;
    colorEntropy: number;
    confidence: number;
    edgeDensity: number;
    gradientScore: number;
    hasTransparency: boolean;
    height: number;
    imageType: string;
    sampledPixels: number;
    semiTransparentRatio: number;
    textureComplexity: number;
    transparentRatio: number;
    width: number;
}

export class AvifPlanView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    qualities: Uint8Array;
}

export class JpegPlanView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    qualities: Uint8Array;
}

export class PngPlanView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    colors: Uint32Array;
    dither: number;
    fastLevel: number;
    maxFinalists: number;
    oxipngLevel: number;
    preferLossless: boolean;
}

export class QualityView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    accepted: boolean;
    alphaEdgeError: number;
    get alphaError(): number | undefined;
    set alphaError(value: number | null | undefined);
    alphaMax: number;
    blockHotRatio: number;
    blockMaeMax: number;
    blockSize: number;
    edgeError: number;
    mae: number;
    mse: number;
    p95Error: number;
    p99Error: number;
    rmse: number;
    ssim: number;
}

export class WebpPlanView {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    qualities: Uint8Array;
}

export function analyzeImage(pixels: Uint8Array, width: number, height: number): AnalysisView;

export function avifStrategy(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number): AvifPlanView;

export function compareImages(original: Uint8Array, candidate: Uint8Array, width: number, height: number, fast: boolean): QualityView;

export function compressionAdvice(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number): AdviceView;

export function jpegStrategy(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number): JpegPlanView;

export function pngStrategy(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number, extreme: boolean): PngPlanView;

export function pngStrategyPhase2(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number, extreme: boolean): PngPlanView;

export function webpStrategy(width: number, height: number, color_count_estimate: number, color_entropy: number, edge_density: number, texture_complexity: number, gradient_score: number, has_transparency: boolean, transparent_ratio: number, semi_transparent_ratio: number, sampled_pixels: number): WebpPlanView;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_adviceview_free: (a: number, b: number) => void;
    readonly __wbg_analysisview_free: (a: number, b: number) => void;
    readonly __wbg_avifplanview_free: (a: number, b: number) => void;
    readonly __wbg_get_adviceview_format: (a: number) => [number, number];
    readonly __wbg_get_adviceview_quality: (a: number) => number;
    readonly __wbg_get_analysisview_colorCountEstimate: (a: number) => number;
    readonly __wbg_get_analysisview_colorEntropy: (a: number) => number;
    readonly __wbg_get_analysisview_confidence: (a: number) => number;
    readonly __wbg_get_analysisview_edgeDensity: (a: number) => number;
    readonly __wbg_get_analysisview_gradientScore: (a: number) => number;
    readonly __wbg_get_analysisview_hasTransparency: (a: number) => number;
    readonly __wbg_get_analysisview_height: (a: number) => number;
    readonly __wbg_get_analysisview_imageType: (a: number) => [number, number];
    readonly __wbg_get_analysisview_sampledPixels: (a: number) => number;
    readonly __wbg_get_analysisview_semiTransparentRatio: (a: number) => number;
    readonly __wbg_get_analysisview_textureComplexity: (a: number) => number;
    readonly __wbg_get_analysisview_transparentRatio: (a: number) => number;
    readonly __wbg_get_analysisview_width: (a: number) => number;
    readonly __wbg_get_avifplanview_qualities: (a: number) => [number, number];
    readonly __wbg_get_jpegplanview_qualities: (a: number) => [number, number];
    readonly __wbg_get_pngplanview_colors: (a: number) => [number, number];
    readonly __wbg_get_pngplanview_dither: (a: number) => number;
    readonly __wbg_get_pngplanview_fastLevel: (a: number) => number;
    readonly __wbg_get_pngplanview_maxFinalists: (a: number) => number;
    readonly __wbg_get_pngplanview_oxipngLevel: (a: number) => number;
    readonly __wbg_get_pngplanview_preferLossless: (a: number) => number;
    readonly __wbg_get_qualityview_accepted: (a: number) => number;
    readonly __wbg_get_qualityview_alphaEdgeError: (a: number) => number;
    readonly __wbg_get_qualityview_alphaError: (a: number) => [number, number];
    readonly __wbg_get_qualityview_alphaMax: (a: number) => number;
    readonly __wbg_get_qualityview_blockHotRatio: (a: number) => number;
    readonly __wbg_get_qualityview_blockMaeMax: (a: number) => number;
    readonly __wbg_get_qualityview_blockSize: (a: number) => number;
    readonly __wbg_get_qualityview_edgeError: (a: number) => number;
    readonly __wbg_get_qualityview_mae: (a: number) => number;
    readonly __wbg_get_qualityview_mse: (a: number) => number;
    readonly __wbg_get_qualityview_p95Error: (a: number) => number;
    readonly __wbg_get_qualityview_p99Error: (a: number) => number;
    readonly __wbg_get_qualityview_rmse: (a: number) => number;
    readonly __wbg_get_qualityview_ssim: (a: number) => number;
    readonly __wbg_get_webpplanview_qualities: (a: number) => [number, number];
    readonly __wbg_jpegplanview_free: (a: number, b: number) => void;
    readonly __wbg_pngplanview_free: (a: number, b: number) => void;
    readonly __wbg_qualityview_free: (a: number, b: number) => void;
    readonly __wbg_set_adviceview_format: (a: number, b: number, c: number) => void;
    readonly __wbg_set_adviceview_quality: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_colorCountEstimate: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_colorEntropy: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_confidence: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_edgeDensity: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_gradientScore: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_hasTransparency: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_height: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_imageType: (a: number, b: number, c: number) => void;
    readonly __wbg_set_analysisview_sampledPixels: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_semiTransparentRatio: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_textureComplexity: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_transparentRatio: (a: number, b: number) => void;
    readonly __wbg_set_analysisview_width: (a: number, b: number) => void;
    readonly __wbg_set_avifplanview_qualities: (a: number, b: number, c: number) => void;
    readonly __wbg_set_jpegplanview_qualities: (a: number, b: number, c: number) => void;
    readonly __wbg_set_pngplanview_colors: (a: number, b: number, c: number) => void;
    readonly __wbg_set_pngplanview_dither: (a: number, b: number) => void;
    readonly __wbg_set_pngplanview_fastLevel: (a: number, b: number) => void;
    readonly __wbg_set_pngplanview_maxFinalists: (a: number, b: number) => void;
    readonly __wbg_set_pngplanview_oxipngLevel: (a: number, b: number) => void;
    readonly __wbg_set_pngplanview_preferLossless: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_accepted: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_alphaEdgeError: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_alphaError: (a: number, b: number, c: number) => void;
    readonly __wbg_set_qualityview_alphaMax: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_blockHotRatio: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_blockMaeMax: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_blockSize: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_edgeError: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_mae: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_mse: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_p95Error: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_p99Error: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_rmse: (a: number, b: number) => void;
    readonly __wbg_set_qualityview_ssim: (a: number, b: number) => void;
    readonly __wbg_set_webpplanview_qualities: (a: number, b: number, c: number) => void;
    readonly __wbg_webpplanview_free: (a: number, b: number) => void;
    readonly analyzeImage: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly avifStrategy: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly compareImages: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly compressionAdvice: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly jpegStrategy: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly pngStrategy: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly pngStrategyPhase2: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly webpStrategy: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
