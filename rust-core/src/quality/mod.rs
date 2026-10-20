//! Quality comparison for equal-sized RGBA images.
//!
//! `fast = true` reads every 4th pixel and places SSIM windows 16 pixels apart.
//! `fast = false` reads every pixel and places SSIM windows 8 pixels apart.
//! Neither mode treats an SSIM value as a pass/fail threshold.

mod alpha;
mod block;
mod edge;
mod error;
mod ssim;

use crate::analyzer::AnalyzeError;

#[derive(Clone, Debug)]
pub struct QualityMetrics {
    pub ssim: f64,
    pub mae: f64,
    pub mse: f64,
    pub rmse: f64,
    pub p95_error: f64,
    pub p99_error: f64,
    pub edge_error: f64,
    pub alpha_error: Option<f64>,
    pub alpha_max: f64,
    pub alpha_edge_error: f64,
    pub block_size: u32,
    pub block_mae_max: f64,
    pub block_hot_ratio: f64,
}

/// Initial gates carried over from the current mean-error rule, plus guards for
/// edges and alpha. SSIM is reported and used only as a near-tie breaker.
pub fn acceptable(metrics: &QualityMetrics) -> bool {
    // Edge 8 rejected text pages whose 4/16-color output still looked clean and
    // matched the existing MAE<=2 product. 12 keeps those. Alpha-edge stays at 8
    // because transparent illustrations showed fringe error there.
    if metrics.mae > 2.0 || metrics.edge_error > 12.0 {
        return false;
    }
    matches!(metrics.alpha_error, Some(value) if value > 1.0) == false && metrics.alpha_edge_error <= 8.0
}

pub fn compare_rgba(original: &[u8], candidate: &[u8], width: u32, height: u32, fast: bool) -> Result<QualityMetrics, AnalyzeError> {
    if width == 0 || height == 0 {
        return Err(AnalyzeError::EmptyDimension);
    }
    let expected = u64::from(width).checked_mul(u64::from(height)).and_then(|pixels| pixels.checked_mul(4)).ok_or(AnalyzeError::DimensionTooLarge)?;
    if original.len() as u64 != expected || candidate.len() as u64 != expected {
        return Err(AnalyzeError::LengthMismatch { expected, actual: original.len().min(candidate.len()) });
    }
    let error_step = if fast { 4 } else { 1 };
    let ssim_step = if fast { 16 } else { 8 };
    let channels = error::channel_error(original, candidate, error_step);
    let alpha = alpha::alpha_error(original, candidate, width, error_step);
    let blocks = block::block_profile(original, candidate, width, height, 32, error_step, channels.mae);
    Ok(QualityMetrics {
        ssim: ssim::ssim(original, candidate, width, height, ssim_step),
        mae: channels.mae,
        mse: channels.mse,
        rmse: channels.rmse,
        p95_error: channels.p95,
        p99_error: channels.p99,
        edge_error: edge::edge_error(original, candidate, width, height, error_step),
        alpha_error: alpha.mae,
        alpha_max: alpha.max_error,
        alpha_edge_error: alpha.edge_error,
        block_size: blocks.block_size,
        block_mae_max: blocks.block_mae_max,
        block_hot_ratio: blocks.block_hot_ratio,
    })
}
