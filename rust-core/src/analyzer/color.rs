//! Color distribution over a sampled pixel set.
//!
//! `color_count_estimate` is the number of distinct 8-bit RGB triples seen in the
//! sample. It is exact only when the sample covers every pixel (images of at most
//! [`crate::analyzer::SAMPLE_BUDGET`] pixels). Otherwise it is a lower bound of
//! the sampled subset, not a full-image unique-color count.
//!
//! `color_entropy` is the Shannon entropy of a 5-bit-per-channel RGB histogram
//! (32×32×32 = 32_768 bins), divided by 15. A single occupied bin is 0. A
//! perfectly uniform histogram over all 15 bits would be 1. The value is in [0, 1].

use std::collections::HashSet;

pub const BUCKETS: usize = 32 * 32 * 32;

pub struct ColorStats {
    pub histogram: Vec<u32>,
    unique_rgb: HashSet<u32>,
    pub samples: u32,
}

impl ColorStats {
    pub fn new() -> Self {
        Self {
            histogram: vec![0; BUCKETS],
            unique_rgb: HashSet::with_capacity(4096),
            samples: 0,
        }
    }

    pub fn observe(&mut self, rgb: u32) {
        self.samples += 1;
        let bucket = (((rgb >> 19) & 0x1f) << 10) | (((rgb >> 11) & 0x1f) << 5) | ((rgb >> 3) & 0x1f);
        self.histogram[bucket as usize] += 1;
        self.unique_rgb.insert(rgb);
    }

    pub fn color_count_estimate(&self) -> u32 {
        self.unique_rgb.len() as u32
    }

    /// Normalized entropy in [0, 1]. See module docs.
    pub fn color_entropy(&self) -> f64 {
        if self.samples == 0 {
            return 0.0;
        }
        let total = f64::from(self.samples);
        let mut entropy = 0.0;
        for count in &self.histogram {
            if *count == 0 {
                continue;
            }
            let p = f64::from(*count) / total;
            entropy -= p * p.log2();
        }
        (entropy / 15.0).clamp(0.0, 1.0)
    }
}
