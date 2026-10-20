//! Per-pixel RGB error on visible pixels.
//!
//! A pixel is skipped when both the original and the candidate are fully
//! transparent, so hidden RGB values cannot move the score. Otherwise each
//! channel is compared after premultiplication by its own alpha:
//! `channel * alpha / 255`. Fully opaque pixels stay unchanged.
//!
//! MAE is the mean absolute channel error. MSE and RMSE use the same channels.
//! P95 and P99 use the per-pixel maximum channel error, via a 256-bin histogram.
//! All of these are in 0–255 channel units.

#[derive(Clone, Copy, Debug)]
pub struct ChannelError {
    pub mae: f64,
    pub mse: f64,
    pub rmse: f64,
    pub p95: f64,
    pub p99: f64,
    #[allow(dead_code)]
    pub samples: u32,
}

pub fn channel_error(original: &[u8], candidate: &[u8], step: usize) -> ChannelError {
    let mut hist = [0u32; 256];
    let mut abs_sum = 0u64;
    let mut square_sum = 0u64;
    let mut channels = 0u64;
    let mut pixels = 0u32;
    let pixel_count = original.len() / 4;
    let mut index = 0;
    while index < pixel_count {
        let offset = index * 4;
        if let Some(max_error) = observe_pair(
            &original[offset..offset + 4],
            &candidate[offset..offset + 4],
            &mut abs_sum,
            &mut square_sum,
            &mut channels,
        ) {
            hist[max_error as usize] += 1;
            pixels += 1;
        }
        index += step.max(1);
    }
    let mae = if channels == 0 { 0.0 } else { abs_sum as f64 / channels as f64 };
    let mse = if channels == 0 { 0.0 } else { square_sum as f64 / channels as f64 };
    ChannelError {
        mae,
        mse,
        rmse: mse.sqrt(),
        p95: percentile(&hist, pixels, 0.95),
        p99: percentile(&hist, pixels, 0.99),
        samples: pixels,
    }
}

fn observe_pair(original: &[u8], candidate: &[u8], abs_sum: &mut u64, square_sum: &mut u64, channels: &mut u64) -> Option<u8> {
    if original[3] == 0 && candidate[3] == 0 {
        return None;
    }
    let left = premul(original);
    let right = premul(candidate);
    let mut max_error = 0u8;
    for channel in 0..3 {
        let delta = left[channel].abs_diff(right[channel]);
        *abs_sum += u64::from(delta);
        *square_sum += u64::from(delta) * u64::from(delta);
        *channels += 1;
        max_error = max_error.max(delta);
    }
    Some(max_error)
}

pub fn premul(pixel: &[u8]) -> [u8; 3] {
    let alpha = u16::from(pixel[3]);
    if alpha == 255 {
        return [pixel[0], pixel[1], pixel[2]];
    }
    if alpha == 0 {
        return [0, 0, 0];
    }
    [
        ((u16::from(pixel[0]) * alpha) / 255) as u8,
        ((u16::from(pixel[1]) * alpha) / 255) as u8,
        ((u16::from(pixel[2]) * alpha) / 255) as u8,
    ]
}

fn percentile(hist: &[u32; 256], total: u32, fraction: f64) -> f64 {
    if total == 0 {
        return 0.0;
    }
    let target = ((fraction * f64::from(total)).ceil() as u32).clamp(1, total);
    let mut seen = 0u32;
    for (value, count) in hist.iter().enumerate() {
        seen += *count;
        if seen >= target {
            return value as f64;
        }
    }
    255.0
}
