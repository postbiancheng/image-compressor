//! Block MAE for local defects that a global average can hide.
//!
//! The image is split into a caller-chosen square. Each block stores the mean
//! absolute error of its visible pixels. `block_mae_max` is the worst block.
//! `block_hot_ratio` is the fraction of populated blocks whose MAE exceeds
//! `max(4, 3 × global MAE)`. These values are for ranking and reports. They are
//! not a pass/fail gate.
//!
//! 32px is the default used by `compare_rgba`: a one-pixel text stroke is a
//! larger share of a 32px cell than of a 64px cell, so the max stays sensitive
//! without allocating a grid per pixel.

use super::error::premul;

#[derive(Clone, Copy, Debug)]
pub struct BlockProfile {
    pub block_size: u32,
    pub block_mae_max: f64,
    pub block_hot_ratio: f64,
    #[allow(dead_code)]
    pub block_count: u32,
}

pub fn block_profile(original: &[u8], candidate: &[u8], width: u32, height: u32, block_size: u32, step: usize, global_mae: f64) -> BlockProfile {
    let block = block_size.max(8) as usize;
    let width = width as usize;
    let height = height as usize;
    let columns = width.div_ceil(block);
    let rows = height.div_ceil(block);
    let mut sums = vec![0u64; columns * rows];
    let mut counts = vec![0u32; columns * rows];
    let step = step.max(1);
    let mut index = 0;
    let pixel_count = width * height;
    while index < pixel_count {
        let offset = index * 4;
        let left = &original[offset..offset + 4];
        let right = &candidate[offset..offset + 4];
        if left[3] != 0 || right[3] != 0 {
            let a = premul(left);
            let b = premul(right);
            let error = u64::from(a[0].abs_diff(b[0])) + u64::from(a[1].abs_diff(b[1])) + u64::from(a[2].abs_diff(b[2]));
            let cell = (index / width) / block * columns + (index % width) / block;
            sums[cell] += error;
            counts[cell] += 3;
        }
        index += step;
    }
    let mut populated = 0u32;
    let mut hot = 0u32;
    let mut max_mae = 0.0f64;
    let hot_line = 4.0_f64.max(global_mae * 3.0);
    for (sum, count) in sums.iter().zip(counts.iter()) {
        if *count < 8 {
            continue;
        }
        populated += 1;
        let mae = *sum as f64 / f64::from(*count);
        max_mae = max_mae.max(mae);
        if mae > hot_line {
            hot += 1;
        }
    }
    BlockProfile {
        block_size: block as u32,
        block_mae_max: max_mae,
        block_hot_ratio: if populated == 0 { 0.0 } else { f64::from(hot) / f64::from(populated) },
        block_count: populated,
    }
}
