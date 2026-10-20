//! Structural similarity on premultiplied luminance.
//!
//! This is the Wang SSIM formula with an 11×11 Gaussian window, sigma 1.5,
//! `c1 = (0.01 × 255)²` and `c2 = (0.03 × 255)²`. Luminance is
//! `Y = (54R + 183G + 19B) / 256` after premultiplication, so fully transparent
//! pixels contribute black rather than their hidden RGB.
//!
//! Windows are placed on a grid. `step` is the distance between window centers.
//! `step = 1` visits every valid center. Images smaller than 11×11 use one
//! uniform window over the whole image. The returned value is the mean of the
//! window scores and stays in about [-1, 1]; identical images score 1.

use super::error::premul;

const RADIUS: i32 = 5;
const C1: f64 = 6.5025;
const C2: f64 = 58.5225;

pub fn ssim(original: &[u8], candidate: &[u8], width: u32, height: u32, step: usize) -> f64 {
    let width = width as usize;
    let height = height as usize;
    let mut left = vec![0u8; width * height];
    let mut right = vec![0u8; width * height];
    for index in 0..width * height {
        left[index] = y_of(&original[index * 4..index * 4 + 4]);
        right[index] = y_of(&candidate[index * 4..index * 4 + 4]);
    }
    if width < 11 || height < 11 {
        return window_score(&left, &right, width, 0, 0, width, height, false);
    }
    let kernel = gaussian_kernel();
    let step = step.max(1);
    let mut sum = 0.0;
    let mut windows = 0u32;
    let mut y = RADIUS as usize;
    while y + (RADIUS as usize) < height {
        let mut x = RADIUS as usize;
        while x + (RADIUS as usize) < width {
            sum += gaussian_window(&left, &right, width, x, y, &kernel);
            windows += 1;
            x += step;
        }
        y += step;
    }
    if windows == 0 { 1.0 } else { sum / f64::from(windows) }
}

fn y_of(pixel: &[u8]) -> u8 {
    let rgb = premul(pixel);
    ((u32::from(rgb[0]) * 54 + u32::from(rgb[1]) * 183 + u32::from(rgb[2]) * 19) >> 8) as u8
}

fn gaussian_kernel() -> [f64; 121] {
    let mut kernel = [0.0; 121];
    let mut sum = 0.0;
    for y in -RADIUS..=RADIUS {
        for x in -RADIUS..=RADIUS {
            let weight = (-((x * x + y * y) as f64) / (2.0 * 1.5 * 1.5)).exp();
            kernel[((y + RADIUS) * 11 + (x + RADIUS)) as usize] = weight;
            sum += weight;
        }
    }
    for weight in &mut kernel {
        *weight /= sum;
    }
    kernel
}

fn gaussian_window(left: &[u8], right: &[u8], width: usize, cx: usize, cy: usize, kernel: &[f64; 121]) -> f64 {
    let mut mean_l = 0.0;
    let mut mean_r = 0.0;
    let mut square_l = 0.0;
    let mut square_r = 0.0;
    let mut product = 0.0;
    for y in -RADIUS..=RADIUS {
        for x in -RADIUS..=RADIUS {
            let weight = kernel[((y + RADIUS) * 11 + (x + RADIUS)) as usize];
            let sample_l = f64::from(left[(cy as i32 + y) as usize * width + (cx as i32 + x) as usize]);
            let sample_r = f64::from(right[(cy as i32 + y) as usize * width + (cx as i32 + x) as usize]);
            mean_l += weight * sample_l;
            mean_r += weight * sample_r;
            square_l += weight * sample_l * sample_l;
            square_r += weight * sample_r * sample_r;
            product += weight * sample_l * sample_r;
        }
    }
    score(mean_l, mean_r, square_l - mean_l * mean_l, square_r - mean_r * mean_r, product - mean_l * mean_r)
}

fn window_score(left: &[u8], right: &[u8], stride: usize, x0: usize, y0: usize, width: usize, height: usize, _gaussian: bool) -> f64 {
    let mut count = 0.0;
    let mut mean_l = 0.0;
    let mut mean_r = 0.0;
    let mut square_l = 0.0;
    let mut square_r = 0.0;
    let mut product = 0.0;
    for y in y0..y0 + height {
        for x in x0..x0 + width {
            let sample_l = f64::from(left[y * stride + x]);
            let sample_r = f64::from(right[y * stride + x]);
            mean_l += sample_l;
            mean_r += sample_r;
            square_l += sample_l * sample_l;
            square_r += sample_r * sample_r;
            product += sample_l * sample_r;
            count += 1.0;
        }
    }
    mean_l /= count;
    mean_r /= count;
    square_l /= count;
    square_r /= count;
    product /= count;
    score(mean_l, mean_r, square_l - mean_l * mean_l, square_r - mean_r * mean_r, product - mean_l * mean_r)
}

fn score(mean_l: f64, mean_r: f64, var_l: f64, var_r: f64, cov: f64) -> f64 {
    let var_l = var_l.max(0.0);
    let var_r = var_r.max(0.0);
    ((2.0 * mean_l * mean_r + C1) * (2.0 * cov + C2)) / ((mean_l * mean_l + mean_r * mean_r + C1) * (var_l + var_r + C2))
}
