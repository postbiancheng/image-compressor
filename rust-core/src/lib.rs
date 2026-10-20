mod advice;
mod analyzer;
mod avif;
mod jpeg;
mod png;
mod quality;
mod webp;

pub use advice::{suggest_advice, Advice};
pub use analyzer::{analyze_rgba, AlphaKind, AnalyzeError, ImageAnalysis, ImageKind, SAMPLE_BUDGET};
pub use avif::{suggest_avif, AvifPlan};
pub use jpeg::{suggest_jpeg, JpegPlan};
pub use png::{suggest_png, suggest_png_phase2, PngPlan};
pub use webp::{suggest_webp, WebpPlan};
pub use quality::{acceptable, compare_rgba, QualityMetrics};

#[cfg(target_arch = "wasm32")]
mod wasm_api {
    use wasm_bindgen::prelude::*;

    use crate::analyze_rgba;

    #[wasm_bindgen(js_name = analyzeImage)]
    pub fn analyze_image(pixels: &[u8], width: u32, height: u32) -> Result<AnalysisView, JsError> {
        analyze_rgba(pixels, width, height).map(AnalysisView::from).map_err(|error| JsError::new(&error.to_string()))
    }

    #[wasm_bindgen(getter_with_clone)]
    pub struct AnalysisView {
        pub width: u32,
        pub height: u32,
        #[wasm_bindgen(js_name = colorCountEstimate)]
        pub color_count_estimate: u32,
        #[wasm_bindgen(js_name = colorEntropy)]
        pub color_entropy: f64,
        #[wasm_bindgen(js_name = edgeDensity)]
        pub edge_density: f64,
        #[wasm_bindgen(js_name = textureComplexity)]
        pub texture_complexity: f64,
        #[wasm_bindgen(js_name = gradientScore)]
        pub gradient_score: f64,
        #[wasm_bindgen(js_name = hasTransparency)]
        pub has_transparency: bool,
        #[wasm_bindgen(js_name = transparentRatio)]
        pub transparent_ratio: f64,
        #[wasm_bindgen(js_name = semiTransparentRatio)]
        pub semi_transparent_ratio: f64,
        #[wasm_bindgen(js_name = imageType)]
        pub image_type: String,
        pub confidence: f64,
        #[wasm_bindgen(js_name = sampledPixels)]
        pub sampled_pixels: u32,
    }

    impl From<crate::ImageAnalysis> for AnalysisView {
        fn from(value: crate::ImageAnalysis) -> Self {
            Self {
                width: value.width,
                height: value.height,
                color_count_estimate: value.color_count_estimate,
                color_entropy: value.color_entropy,
                edge_density: value.edge_density,
                texture_complexity: value.texture_complexity,
                gradient_score: value.gradient_score,
                has_transparency: value.has_transparency,
                transparent_ratio: value.transparent_ratio,
                semi_transparent_ratio: value.semi_transparent_ratio,
                image_type: value.image_type.to_string(),
                confidence: value.confidence,
                sampled_pixels: value.sampled_pixels,
            }
        }
    }

    #[wasm_bindgen(getter_with_clone, js_name = QualityView)]
    pub struct QualityView {
        pub ssim: f64,
        pub mae: f64,
        pub mse: f64,
        pub rmse: f64,
        #[wasm_bindgen(js_name = p95Error)]
        pub p95_error: f64,
        #[wasm_bindgen(js_name = p99Error)]
        pub p99_error: f64,
        #[wasm_bindgen(js_name = edgeError)]
        pub edge_error: f64,
        #[wasm_bindgen(js_name = alphaError)]
        pub alpha_error: Option<f64>,
        #[wasm_bindgen(js_name = alphaMax)]
        pub alpha_max: f64,
        #[wasm_bindgen(js_name = alphaEdgeError)]
        pub alpha_edge_error: f64,
        #[wasm_bindgen(js_name = blockSize)]
        pub block_size: u32,
        #[wasm_bindgen(js_name = blockMaeMax)]
        pub block_mae_max: f64,
        #[wasm_bindgen(js_name = blockHotRatio)]
        pub block_hot_ratio: f64,
        pub accepted: bool,
    }

    #[wasm_bindgen(js_name = compareImages)]
    pub fn compare_images(original: &[u8], candidate: &[u8], width: u32, height: u32, fast: bool) -> Result<QualityView, JsError> {
        let metrics = crate::compare_rgba(original, candidate, width, height, fast).map_err(|error| JsError::new(&error.to_string()))?;
        let accepted = crate::acceptable(&metrics);
        Ok(QualityView {
            ssim: metrics.ssim,
            mae: metrics.mae,
            mse: metrics.mse,
            rmse: metrics.rmse,
            p95_error: metrics.p95_error,
            p99_error: metrics.p99_error,
            edge_error: metrics.edge_error,
            alpha_error: metrics.alpha_error,
            alpha_max: metrics.alpha_max,
            alpha_edge_error: metrics.alpha_edge_error,
            block_size: metrics.block_size,
            block_mae_max: metrics.block_mae_max,
            block_hot_ratio: metrics.block_hot_ratio,
            accepted,
        })
    }

    #[wasm_bindgen(getter_with_clone, js_name = PngPlanView)]
    pub struct PngPlanView {
        pub colors: Vec<u32>,
        pub dither: f32,
        #[wasm_bindgen(js_name = fastLevel)]
        pub fast_level: u8,
        #[wasm_bindgen(js_name = oxipngLevel)]
        pub oxipng_level: u8,
        #[wasm_bindgen(js_name = maxFinalists)]
        pub max_finalists: u8,
        #[wasm_bindgen(js_name = preferLossless)]
        pub prefer_lossless: bool,
    }

    #[wasm_bindgen(js_name = pngStrategy)]
    pub fn png_strategy(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
        extreme: bool,
    ) -> PngPlanView {
        let analysis = crate::ImageAnalysis {
            width,
            height,
            color_count_estimate,
            color_entropy,
            edge_density,
            texture_complexity,
            gradient_score,
            has_transparency,
            transparent_ratio,
            semi_transparent_ratio,
            image_type: "UNKNOWN",
            confidence: 0.0,
            alpha_kind: crate::AlphaKind::Opaque,
            sampled_pixels,
        };
        let plan = crate::suggest_png(&analysis, extreme);
        PngPlanView {
            colors: plan.colors,
            dither: plan.dither,
            fast_level: plan.fast_level,
            oxipng_level: plan.oxipng_level,
            max_finalists: plan.max_finalists,
            prefer_lossless: plan.prefer_lossless,
        }
    }

    #[wasm_bindgen(js_name = pngStrategyPhase2)]
    pub fn png_strategy_phase2(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
        extreme: bool,
    ) -> PngPlanView {
        let analysis = crate::ImageAnalysis {
            width,
            height,
            color_count_estimate,
            color_entropy,
            edge_density,
            texture_complexity,
            gradient_score,
            has_transparency,
            transparent_ratio,
            semi_transparent_ratio,
            image_type: "UNKNOWN",
            confidence: 0.0,
            alpha_kind: crate::AlphaKind::Opaque,
            sampled_pixels,
        };
        let plan = crate::suggest_png_phase2(&analysis, extreme);
        PngPlanView {
            colors: plan.colors,
            dither: plan.dither,
            fast_level: plan.fast_level,
            oxipng_level: plan.oxipng_level,
            max_finalists: plan.max_finalists,
            prefer_lossless: plan.prefer_lossless,
        }
    }

    #[wasm_bindgen(getter_with_clone, js_name = JpegPlanView)]
    pub struct JpegPlanView {
        pub qualities: Vec<u8>,
    }

    #[wasm_bindgen(js_name = jpegStrategy)]
    pub fn jpeg_strategy(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
    ) -> JpegPlanView {
        let analysis = crate::ImageAnalysis {
            width,
            height,
            color_count_estimate,
            color_entropy,
            edge_density,
            texture_complexity,
            gradient_score,
            has_transparency,
            transparent_ratio,
            semi_transparent_ratio,
            image_type: "UNKNOWN",
            confidence: 0.0,
            alpha_kind: crate::AlphaKind::Opaque,
            sampled_pixels,
        };
        JpegPlanView { qualities: crate::suggest_jpeg(&analysis).qualities }
    }

    fn analysis_from_parts(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
    ) -> crate::ImageAnalysis {
        crate::ImageAnalysis {
            width,
            height,
            color_count_estimate,
            color_entropy,
            edge_density,
            texture_complexity,
            gradient_score,
            has_transparency,
            transparent_ratio,
            semi_transparent_ratio,
            image_type: "UNKNOWN",
            confidence: 0.0,
            alpha_kind: crate::AlphaKind::Opaque,
            sampled_pixels,
        }
    }

    #[wasm_bindgen(getter_with_clone, js_name = WebpPlanView)]
    pub struct WebpPlanView {
        pub qualities: Vec<u8>,
    }

    #[wasm_bindgen(js_name = webpStrategy)]
    pub fn webp_strategy(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
    ) -> WebpPlanView {
        let analysis = analysis_from_parts(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
        WebpPlanView { qualities: crate::suggest_webp(&analysis).qualities }
    }

    #[wasm_bindgen(getter_with_clone, js_name = AvifPlanView)]
    pub struct AvifPlanView {
        pub qualities: Vec<u8>,
    }

    #[wasm_bindgen(js_name = avifStrategy)]
    pub fn avif_strategy(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
    ) -> AvifPlanView {
        let analysis = analysis_from_parts(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
        AvifPlanView { qualities: crate::suggest_avif(&analysis).qualities }
    }

    #[wasm_bindgen(getter_with_clone, js_name = AdviceView)]
    pub struct AdviceView {
        pub format: String,
        pub quality: u8,
    }

    #[wasm_bindgen(js_name = compressionAdvice)]
    pub fn compression_advice(
        width: u32,
        height: u32,
        color_count_estimate: u32,
        color_entropy: f64,
        edge_density: f64,
        texture_complexity: f64,
        gradient_score: f64,
        has_transparency: bool,
        transparent_ratio: f64,
        semi_transparent_ratio: f64,
        sampled_pixels: u32,
    ) -> AdviceView {
        let analysis = analysis_from_parts(width, height, color_count_estimate, color_entropy, edge_density, texture_complexity, gradient_score, has_transparency, transparent_ratio, semi_transparent_ratio, sampled_pixels);
        let advice = crate::suggest_advice(&analysis);
        AdviceView { format: advice.format.to_string(), quality: advice.quality }
    }
}
