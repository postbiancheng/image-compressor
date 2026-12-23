/* @ts-self-types="./halo_compress_core.d.ts" */

export class AdviceView {
    static __wrap(ptr) {
        const obj = Object.create(AdviceView.prototype);
        obj.__wbg_ptr = ptr;
        AdviceViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AdviceViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_adviceview_free(ptr, 0);
    }
    /**
     * @returns {string}
     */
    get format() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.__wbg_get_adviceview_format(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    get quality() {
        const ret = wasm.__wbg_get_adviceview_quality(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {string} arg0
     */
    set format(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_adviceview_format(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} arg0
     */
    set quality(arg0) {
        wasm.__wbg_set_adviceview_quality(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) AdviceView.prototype[Symbol.dispose] = AdviceView.prototype.free;

export class AnalysisView {
    static __wrap(ptr) {
        const obj = Object.create(AnalysisView.prototype);
        obj.__wbg_ptr = ptr;
        AnalysisViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AnalysisViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_analysisview_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get colorCountEstimate() {
        const ret = wasm.__wbg_get_analysisview_colorCountEstimate(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get colorEntropy() {
        const ret = wasm.__wbg_get_analysisview_colorEntropy(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get confidence() {
        const ret = wasm.__wbg_get_analysisview_confidence(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get edgeDensity() {
        const ret = wasm.__wbg_get_analysisview_edgeDensity(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get gradientScore() {
        const ret = wasm.__wbg_get_analysisview_gradientScore(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get hasTransparency() {
        const ret = wasm.__wbg_get_analysisview_hasTransparency(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get height() {
        const ret = wasm.__wbg_get_analysisview_height(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {string}
     */
    get imageType() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.__wbg_get_analysisview_imageType(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    get sampledPixels() {
        const ret = wasm.__wbg_get_analysisview_sampledPixels(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get semiTransparentRatio() {
        const ret = wasm.__wbg_get_analysisview_semiTransparentRatio(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get textureComplexity() {
        const ret = wasm.__wbg_get_analysisview_textureComplexity(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get transparentRatio() {
        const ret = wasm.__wbg_get_analysisview_transparentRatio(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get width() {
        const ret = wasm.__wbg_get_analysisview_width(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} arg0
     */
    set colorCountEstimate(arg0) {
        wasm.__wbg_set_analysisview_colorCountEstimate(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set colorEntropy(arg0) {
        wasm.__wbg_set_analysisview_colorEntropy(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set confidence(arg0) {
        wasm.__wbg_set_analysisview_confidence(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set edgeDensity(arg0) {
        wasm.__wbg_set_analysisview_edgeDensity(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set gradientScore(arg0) {
        wasm.__wbg_set_analysisview_gradientScore(this.__wbg_ptr, arg0);
    }
    /**
     * @param {boolean} arg0
     */
    set hasTransparency(arg0) {
        wasm.__wbg_set_analysisview_hasTransparency(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set height(arg0) {
        wasm.__wbg_set_analysisview_height(this.__wbg_ptr, arg0);
    }
    /**
     * @param {string} arg0
     */
    set imageType(arg0) {
        const ptr0 = passStringToWasm0(arg0, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_analysisview_imageType(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} arg0
     */
    set sampledPixels(arg0) {
        wasm.__wbg_set_analysisview_sampledPixels(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set semiTransparentRatio(arg0) {
        wasm.__wbg_set_analysisview_semiTransparentRatio(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set textureComplexity(arg0) {
        wasm.__wbg_set_analysisview_textureComplexity(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set transparentRatio(arg0) {
        wasm.__wbg_set_analysisview_transparentRatio(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set width(arg0) {
        wasm.__wbg_set_analysisview_width(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) AnalysisView.prototype[Symbol.dispose] = AnalysisView.prototype.free;

export class AvifPlanView {
    static __wrap(ptr) {
        const obj = Object.create(AvifPlanView.prototype);
        obj.__wbg_ptr = ptr;
        AvifPlanViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AvifPlanViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_avifplanview_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    get qualities() {
        const ret = wasm.__wbg_get_avifplanview_qualities(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {Uint8Array} arg0
     */
    set qualities(arg0) {
        const ptr0 = passArray8ToWasm0(arg0, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_avifplanview_qualities(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) AvifPlanView.prototype[Symbol.dispose] = AvifPlanView.prototype.free;

export class JpegPlanView {
    static __wrap(ptr) {
        const obj = Object.create(JpegPlanView.prototype);
        obj.__wbg_ptr = ptr;
        JpegPlanViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JpegPlanViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jpegplanview_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    get qualities() {
        const ret = wasm.__wbg_get_jpegplanview_qualities(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {Uint8Array} arg0
     */
    set qualities(arg0) {
        const ptr0 = passArray8ToWasm0(arg0, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_jpegplanview_qualities(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) JpegPlanView.prototype[Symbol.dispose] = JpegPlanView.prototype.free;

export class PngPlanView {
    static __wrap(ptr) {
        const obj = Object.create(PngPlanView.prototype);
        obj.__wbg_ptr = ptr;
        PngPlanViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PngPlanViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pngplanview_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    get colors() {
        const ret = wasm.__wbg_get_pngplanview_colors(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    get dither() {
        const ret = wasm.__wbg_get_pngplanview_dither(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get fastLevel() {
        const ret = wasm.__wbg_get_pngplanview_fastLevel(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get maxFinalists() {
        const ret = wasm.__wbg_get_pngplanview_maxFinalists(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get oxipngLevel() {
        const ret = wasm.__wbg_get_pngplanview_oxipngLevel(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    get preferLossless() {
        const ret = wasm.__wbg_get_pngplanview_preferLossless(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @param {Uint32Array} arg0
     */
    set colors(arg0) {
        const ptr0 = passArray32ToWasm0(arg0, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_pngplanview_colors(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} arg0
     */
    set dither(arg0) {
        wasm.__wbg_set_pngplanview_dither(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set fastLevel(arg0) {
        wasm.__wbg_set_pngplanview_fastLevel(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set maxFinalists(arg0) {
        wasm.__wbg_set_pngplanview_maxFinalists(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set oxipngLevel(arg0) {
        wasm.__wbg_set_pngplanview_oxipngLevel(this.__wbg_ptr, arg0);
    }
    /**
     * @param {boolean} arg0
     */
    set preferLossless(arg0) {
        wasm.__wbg_set_pngplanview_preferLossless(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) PngPlanView.prototype[Symbol.dispose] = PngPlanView.prototype.free;

export class QualityView {
    static __wrap(ptr) {
        const obj = Object.create(QualityView.prototype);
        obj.__wbg_ptr = ptr;
        QualityViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        QualityViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_qualityview_free(ptr, 0);
    }
    /**
     * @returns {boolean}
     */
    get accepted() {
        const ret = wasm.__wbg_get_qualityview_accepted(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    get alphaEdgeError() {
        const ret = wasm.__wbg_get_qualityview_alphaEdgeError(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number | undefined}
     */
    get alphaError() {
        const ret = wasm.__wbg_get_qualityview_alphaError(this.__wbg_ptr);
        return ret[0] === 0 ? undefined : ret[1];
    }
    /**
     * @returns {number}
     */
    get alphaMax() {
        const ret = wasm.__wbg_get_qualityview_alphaMax(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get blockHotRatio() {
        const ret = wasm.__wbg_get_qualityview_blockHotRatio(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get blockMaeMax() {
        const ret = wasm.__wbg_get_qualityview_blockMaeMax(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get blockSize() {
        const ret = wasm.__wbg_get_qualityview_blockSize(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get edgeError() {
        const ret = wasm.__wbg_get_qualityview_edgeError(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get mae() {
        const ret = wasm.__wbg_get_qualityview_mae(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get mse() {
        const ret = wasm.__wbg_get_qualityview_mse(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get p95Error() {
        const ret = wasm.__wbg_get_qualityview_p95Error(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get p99Error() {
        const ret = wasm.__wbg_get_qualityview_p99Error(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get rmse() {
        const ret = wasm.__wbg_get_qualityview_rmse(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get ssim() {
        const ret = wasm.__wbg_get_qualityview_ssim(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {boolean} arg0
     */
    set accepted(arg0) {
        wasm.__wbg_set_qualityview_accepted(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set alphaEdgeError(arg0) {
        wasm.__wbg_set_qualityview_alphaEdgeError(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number | null} [arg0]
     */
    set alphaError(arg0) {
        wasm.__wbg_set_qualityview_alphaError(this.__wbg_ptr, !isLikeNone(arg0), isLikeNone(arg0) ? 0 : arg0);
    }
    /**
     * @param {number} arg0
     */
    set alphaMax(arg0) {
        wasm.__wbg_set_qualityview_alphaMax(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set blockHotRatio(arg0) {
        wasm.__wbg_set_qualityview_blockHotRatio(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set blockMaeMax(arg0) {
        wasm.__wbg_set_qualityview_blockMaeMax(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set blockSize(arg0) {
        wasm.__wbg_set_qualityview_blockSize(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set edgeError(arg0) {
        wasm.__wbg_set_qualityview_edgeError(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set mae(arg0) {
        wasm.__wbg_set_qualityview_mae(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set mse(arg0) {
        wasm.__wbg_set_qualityview_mse(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set p95Error(arg0) {
        wasm.__wbg_set_qualityview_p95Error(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set p99Error(arg0) {
        wasm.__wbg_set_qualityview_p99Error(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set rmse(arg0) {
        wasm.__wbg_set_qualityview_rmse(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set ssim(arg0) {
        wasm.__wbg_set_qualityview_ssim(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) QualityView.prototype[Symbol.dispose] = QualityView.prototype.free;

export class WebpPlanView {
    static __wrap(ptr) {
        const obj = Object.create(WebpPlanView.prototype);
        obj.__wbg_ptr = ptr;
        WebpPlanViewFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WebpPlanViewFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_webpplanview_free(ptr, 0);
    }
    /**
     * @returns {Uint8Array}
     */
    get qualities() {
        const ret = wasm.__wbg_get_webpplanview_qualities(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @param {Uint8Array} arg0
     */
    set qualities(arg0) {
        const ptr0 = passArray8ToWasm0(arg0, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.__wbg_set_webpplanview_qualities(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) WebpPlanView.prototype[Symbol.dispose] = WebpPlanView.prototype.free;

/**
 * @param {Uint8Array} pixels
 * @param {number} width
 * @param {number} height
 * @returns {AnalysisView}
 */
export function analyzeImage(pixels, width, height) {
    const ptr0 = passArray8ToWasm0(pixels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.analyzeImage(ptr0, len0, width, height);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return AnalysisView.__wrap(ret[0]);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @returns {AvifPlanView}
 */
export function avifStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels) {
    const ret = wasm.avifStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
    return AvifPlanView.__wrap(ret);
}

/**
 * @param {Uint8Array} original
 * @param {Uint8Array} candidate
 * @param {number} width
 * @param {number} height
 * @param {boolean} fast
 * @returns {QualityView}
 */
export function compareImages(original, candidate, width, height, fast) {
    const ptr0 = passArray8ToWasm0(original, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(candidate, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.compareImages(ptr0, len0, ptr1, len1, width, height, fast);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return QualityView.__wrap(ret[0]);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @returns {AdviceView}
 */
export function compressionAdvice(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels) {
    const ret = wasm.compressionAdvice(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
    return AdviceView.__wrap(ret);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @returns {JpegPlanView}
 */
export function jpegStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels) {
    const ret = wasm.jpegStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
    return JpegPlanView.__wrap(ret);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @param {boolean} extreme
 * @returns {PngPlanView}
 */
export function pngStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels, extreme) {
    const ret = wasm.pngStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels, extreme);
    return PngPlanView.__wrap(ret);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @param {boolean} extreme
 * @returns {PngPlanView}
 */
export function pngStrategyPhase2(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels, extreme) {
    const ret = wasm.pngStrategyPhase2(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels, extreme);
    return PngPlanView.__wrap(ret);
}

/**
 * @param {number} width
 * @param {number} height
 * @param {number} color_count_estimate
 * @param {number} color_entropy
 * @param {number} edge_density
 * @param {number} texture_complexity
 * @param {number} gradient_score
 * @param {boolean} has_transparency
 * @param {number} transparent_ratio
 * @param {number} semi_transparent_ratio
 * @param {number} sampled_pixels
 * @returns {WebpPlanView}
 */
export function webpStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels) {
    const ret = wasm.webpStrategy(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
    return WebpPlanView.__wrap(ret);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./halo_compress_core_bg.js": import0,
    };
}

const AdviceViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_adviceview_free(ptr, 1));
const AnalysisViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_analysisview_free(ptr, 1));
const AvifPlanViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_avifplanview_free(ptr, 1));
const JpegPlanViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jpegplanview_free(ptr, 1));
const PngPlanViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pngplanview_free(ptr, 1));
const QualityViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_qualityview_free(ptr, 1));
const WebpPlanViewFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_webpplanview_free(ptr, 1));

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('halo_compress_core_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
