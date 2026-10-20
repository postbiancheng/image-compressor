//! Edge error uses a Sobel operator on the original's premultiplied luminance.
//!
//! Magnitude is `|gx| + |gy|`. A pixel is an edge when that magnitude is at least
//! 200. `edge_error` is the RGB MAE, in channel units, of only those pixels.
//! It is 0 when the sample contains no edge pixel. The candidate's edges are not
//! used to choose the mask, so a blurry candidate cannot hide by losing its edges.

use super::error::premul;

pub fn edge_error(original: &[u8], candidate: &[u8], width: u32, height: u32, step: usize) -> f64 {
    let width = width as usize;
    let height = height as usize;
    let mut luminance = vec![0u8; width * height];
    for index in 0..width * height {
        let px = premul(&original[index * 4..index * 4 + 4]);
        luminance[index] = ((u32::from(px[0]) * 54 + u32::from(px[1]) * 183 + u32::from(px[2]) * 19) >> 8) as u8;
    }
    let step = step.max(1);
    let mut abs_sum = 0u64;
    let mut channels = 0u64;
    for y in 1..height.saturating_sub(1) {
        if y % step != 0 {
            continue;
        }
        for x in (1..width.saturating_sub(1)).step_by(step) {
            if sobel(&luminance, width, x, y) < 200 {
                continue;
            }
            let offset = (y * width + x) * 4;
            let left = premul(&original[offset..offset + 4]);
            let right = premul(&candidate[offset..offset + 4]);
            for channel in 0..3 {
                abs_sum += u64::from(left[channel].abs_diff(right[channel]));
                channels += 1;
            }
        }
    }
    if channels == 0 { 0.0 } else { abs_sum as f64 / channels as f64 }
}

fn sobel(luminance: &[u8], width: usize, x: usize, y: usize) -> i32 {
    let at = |x: usize, y: usize| i32::from(luminance[y * width + x]);
    let gx = -at(x - 1, y - 1) + at(x + 1, y - 1) - 2 * at(x - 1, y) + 2 * at(x + 1, y) - at(x - 1, y + 1) + at(x + 1, y + 1);
    let gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
    gx.abs() + gy.abs()
}
