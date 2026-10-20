//! One-pass sampled RGBA8 analysis.
//!
//! The default sample budget is 12_000 pixels. The stride is
//! `max(1, pixel_count / SAMPLE_BUDGET)`, so every visited pixel is evenly spaced
//! and the working set stays bounded. Images at or below the budget are scanned
//! in full. No second copy of the input buffer is made.

mod alpha;
mod classify;
mod color;
mod complexity;

pub use alpha::AlphaKind;
pub use classify::ImageKind;

pub const SAMPLE_BUDGET: u64 = 12_000;

#[derive(Clone, Debug, PartialEq)]
pub struct ImageAnalysis {
    pub width: u32,
    pub height: u32,
    pub color_count_estimate: u32,
    pub color_entropy: f64,
    pub edge_density: f64,
    pub texture_complexity: f64,
    pub gradient_score: f64,
    pub has_transparency: bool,
    pub transparent_ratio: f64,
    pub semi_transparent_ratio: f64,
    pub image_type: &'static str,
    pub confidence: f64,
    pub alpha_kind: AlphaKind,
    pub sampled_pixels: u32,
}

#[derive(Debug, PartialEq, Eq)]
pub enum AnalyzeError {
    EmptyDimension,
    DimensionTooLarge,
    LengthMismatch { expected: u64, actual: usize },
}

impl std::fmt::Display for AnalyzeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptyDimension => write!(f, "图片宽高必须大于 0"),
            Self::DimensionTooLarge => write!(f, "图片尺寸超出可分析范围"),
            Self::LengthMismatch { expected, actual } => {
                write!(f, "像素缓冲区长度错误，期望 {expected} 字节，实际 {actual} 字节")
            }
        }
    }
}

impl std::error::Error for AnalyzeError {}

pub fn analyze_rgba(pixels: &[u8], width: u32, height: u32) -> Result<ImageAnalysis, AnalyzeError> {
    if width == 0 || height == 0 {
        return Err(AnalyzeError::EmptyDimension);
    }
    if width > 1_000_000 || height > 1_000_000 {
        return Err(AnalyzeError::DimensionTooLarge);
    }
    let pixel_count = u64::from(width).checked_mul(u64::from(height)).ok_or(AnalyzeError::DimensionTooLarge)?;
    let expected = pixel_count.checked_mul(4).ok_or(AnalyzeError::DimensionTooLarge)?;
    if expected != pixels.len() as u64 {
        return Err(AnalyzeError::LengthMismatch { expected, actual: pixels.len() });
    }

    let step = (pixel_count / SAMPLE_BUDGET).max(1);
    let mut colors = color::ColorStats::new();
    let mut complexity = complexity::ComplexityStats::default();
    let mut alpha = alpha::AlphaStats::default();
    let width_us = width as usize;

    let mut index = 0u64;
    while index < pixel_count {
        let offset = (index as usize) * 4;
        let r = pixels[offset];
        let g = pixels[offset + 1];
        let b = pixels[offset + 2];
        let a = pixels[offset + 3];
        colors.observe(u32::from(r) << 16 | u32::from(g) << 8 | u32::from(b));
        let y = complexity::ComplexityStats::luminance(r, g, b);
        complexity.observe_luminance(y);
        alpha.observe(a);

        let x = (index as usize) % width_us;
        let y_index = (index as usize) / width_us;
        if x + 1 < width_us {
            let next = pixels[offset + 4..offset + 7].try_into().unwrap_or([0, 0, 0]);
            let delta = i32::from(y) - i32::from(complexity::ComplexityStats::luminance(next[0], next[1], next[2]));
            complexity.observe_delta(delta);
        }
        if y_index + 1 < height as usize {
            let below = offset + width_us * 4;
            let delta = i32::from(y) - i32::from(complexity::ComplexityStats::luminance(pixels[below], pixels[below + 1], pixels[below + 2]));
            complexity.observe_delta(delta);
        }
        if x + 8 < width_us {
            let far = offset + 8 * 4;
            let delta = i32::from(y) - i32::from(complexity::ComplexityStats::luminance(pixels[far], pixels[far + 1], pixels[far + 2]));
            complexity.observe_wide_delta(delta);
        }
        index += step;
    }

    let classified = classify::classify(width, height, &colors, &complexity, &alpha);
    Ok(ImageAnalysis {
        width,
        height,
        color_count_estimate: colors.color_count_estimate(),
        color_entropy: colors.color_entropy(),
        edge_density: complexity.edge_density(),
        texture_complexity: complexity.texture_complexity(),
        gradient_score: complexity.gradient_score(),
        has_transparency: alpha.has_transparency(),
        transparent_ratio: alpha.transparent_ratio(),
        semi_transparent_ratio: alpha.semi_transparent_ratio(),
        image_type: classified.kind.as_str(),
        confidence: classified.confidence,
        alpha_kind: alpha.kind(),
        sampled_pixels: colors.samples,
    })
}
