//! Palette candidate order from continuous image features.
//!
//! Image class labels are not used. Color count is trusted only when the Phase 1
//! sample covered every pixel; otherwise it is a lower bound and the order follows
//! entropy, texture, edge density and alpha coverage.
//!
//! Standard mode returns at most three color counts and two final OxiPNG passes.
//! Extreme mode can return six counts and four final passes. Empty `colors` with
//! `prefer_lossless` means palette quantization is a poor fit.

use crate::analyzer::ImageAnalysis;

const LADDER: [u32; 7] = [4, 8, 16, 32, 64, 128, 256];

#[derive(Clone, Debug, PartialEq)]
pub struct PngPlan {
    pub colors: Vec<u32>,
    pub dither: f32,
    pub fast_level: u8,
    pub oxipng_level: u8,
    pub max_finalists: u8,
    pub prefer_lossless: bool,
}

/// Phase 2 order, kept so the benchmark can compare against the same plans.
pub fn suggest_png_phase2(analysis: &ImageAnalysis, extreme: bool) -> PngPlan {
    let pixels = u64::from(analysis.width) * u64::from(analysis.height);
    let exact = pixels > 0 && u64::from(analysis.sampled_pixels) >= pixels;
    let mut colors = if exact {
        around(analysis.color_count_estimate)
    } else if analysis.color_entropy >= 0.55 && analysis.texture_complexity >= 0.05 {
        Vec::new()
    } else if analysis.color_entropy < 0.12 && analysis.texture_complexity < 0.04 {
        vec![8, 4, 16, 32]
    } else if analysis.color_entropy < 0.28 {
        vec![32, 16, 64, 8]
    } else if analysis.edge_density > 0.12 {
        vec![64, 32, 128, 16]
    } else {
        vec![64, 128, 32, 256]
    };
    if analysis.semi_transparent_ratio > 0.05 && !colors.is_empty() {
        colors.retain(|color| *color >= 16);
        if colors.is_empty() {
            colors = vec![32, 16, 64];
        }
    }
    finish(colors, extreme)
}

pub fn suggest_png(analysis: &ImageAnalysis, extreme: bool) -> PngPlan {
    let pixels = u64::from(analysis.width) * u64::from(analysis.height);
    let exact = pixels > 0 && u64::from(analysis.sampled_pixels) >= pixels;
    let mut colors = if exact {
        around(analysis.color_count_estimate)
    } else if analysis.color_entropy >= 0.55 && analysis.texture_complexity >= 0.05 {
        Vec::new()
    } else if analysis.color_entropy < 0.12 && analysis.texture_complexity < 0.04 {
        // 6 is smaller than 8 when it passes. When 6 misses MAE by a little, 8 is
        // the Phase 2 winner, so it stays ahead of 16.
        vec![6, 4, 8, 16]
    } else if analysis.color_entropy < 0.28 {
        // 48 can be smaller than both 32 and 64 when 32 dithers.
        vec![16, 32, 48, 64]
    } else if analysis.edge_density > 0.12 {
        vec![48, 64, 32, 128]
    } else {
        vec![64, 128, 48, 32]
    };
    // Low-entropy transparency: 16 colors fringed the chicken, 24 passed on the
    // rabbit and was smaller than 32. High-entropy scans stay on the 64/128 path.
    if analysis.semi_transparent_ratio > 0.05 && analysis.color_entropy < 0.28 && !colors.is_empty() {
        colors = vec![24, 32, 48, 64];
    }
    finish(colors, extreme)
}

fn finish(mut colors: Vec<u32>, extreme: bool) -> PngPlan {
    // The flat-text ladder needs 4 and 8 and 16 available. Early stop still
    // skips 8 and 16 once 6 colors has passed, so the common case stays at two tries.
    let mut limit = if extreme { 6 } else { 3 };
    if !extreme && colors.first() == Some(&6) {
        limit = 4;
    }
    colors.truncate(limit);
    let prefer_lossless = colors.is_empty();
    if prefer_lossless {
        colors = vec![256];
    }
    PngPlan {
        colors,
        dither: 1.0,
        fast_level: 1,
        oxipng_level: if extreme { 6 } else { 2 },
        max_finalists: if extreme { 4 } else { 2 },
        prefer_lossless,
    }
}

fn around(count: u32) -> Vec<u32> {
    let start = LADDER.iter().position(|size| *size >= count.max(1)).unwrap_or(LADDER.len() - 1);
    let mut colors = Vec::new();
    for offset in [0, -1, 1, -2, 2, 3] {
        let index = start as i32 + offset;
        if (0..LADDER.len() as i32).contains(&index) {
            colors.push(LADDER[index as usize]);
        }
    }
    colors
}
