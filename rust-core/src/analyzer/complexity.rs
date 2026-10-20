//! Spatial complexity from the same sample used by the color pass.
//!
//! Luminance is the integer Rec.601 approximation
//! `Y = (54*R + 183*G + 19*B) / 256`, range 0–255.
//!
//! For each sampled pixel that has a right or lower neighbor, the absolute
//! luminance difference is recorded. Neighbors are the actual adjacent pixels,
//! not the next sample, so thin edges are still visible.
//!
//! - `edge_density`: share of neighbor pairs whose |ΔY| is at least 28. Range [0, 1].
//! - `texture_complexity`: mean |ΔY| across those pairs, divided by 255. Range [0, 1].
//! - `gradient_score`: share of neighbor pairs whose |ΔY| is between 6 and 36
//!   inclusive. Flat areas and hard edges both score low; smooth ramps score higher.
//!   Range [0, 1].
//! - `luminance_variance` is the population variance of sampled Y, kept for
//!   classification. It is not part of the public normalized metrics.

pub const EDGE_DELTA: i32 = 28;
pub const GRADIENT_MIN: i32 = 6;
pub const GRADIENT_MAX: i32 = 36;

#[derive(Clone, Copy, Default)]
pub struct ComplexityStats {
    pub luminance_sum: u64,
    pub luminance_square_sum: u64,
    pub samples: u32,
    pub neighbor_pairs: u32,
    pub edge_pairs: u32,
    pub delta_sum: u64,
    pub wide_pairs: u32,
    pub gradient_pairs: u32,
}

impl ComplexityStats {
    pub fn luminance(r: u8, g: u8, b: u8) -> u8 {
        ((u32::from(r) * 54 + u32::from(g) * 183 + u32::from(b) * 19) >> 8) as u8
    }

    pub fn observe_luminance(&mut self, y: u8) {
        let value = u64::from(y);
        self.luminance_sum += value;
        self.luminance_square_sum += value * value;
        self.samples += 1;
    }

    pub fn observe_delta(&mut self, delta: i32) {
        let abs = delta.unsigned_abs();
        self.neighbor_pairs += 1;
        self.delta_sum += u64::from(abs);
        if delta.abs() >= EDGE_DELTA {
            self.edge_pairs += 1;
        }
    }

    /// Gradient uses an 8-pixel baseline. A one-pixel ramp of 1 level is too
    /// small to count as an edge, but over 8 pixels it lands in the gradient band.
    pub fn observe_wide_delta(&mut self, delta: i32) {
        self.wide_pairs += 1;
        if (GRADIENT_MIN..=GRADIENT_MAX).contains(&delta.abs()) {
            self.gradient_pairs += 1;
        }
    }

    pub fn edge_density(&self) -> f64 {
        ratio(self.edge_pairs, self.neighbor_pairs)
    }

    pub fn texture_complexity(&self) -> f64 {
        if self.neighbor_pairs == 0 {
            return 0.0;
        }
        (self.delta_sum as f64 / f64::from(self.neighbor_pairs) / 255.0).clamp(0.0, 1.0)
    }

    pub fn gradient_score(&self) -> f64 {
        ratio(self.gradient_pairs, self.wide_pairs)
    }

    pub fn luminance_variance(&self) -> f64 {
        if self.samples == 0 {
            return 0.0;
        }
        let n = f64::from(self.samples);
        let mean = self.luminance_sum as f64 / n;
        (self.luminance_square_sum as f64 / n) - mean * mean
    }
}

fn ratio(part: u32, total: u32) -> f64 {
    if total == 0 { 0.0 } else { f64::from(part) / f64::from(total) }
}
