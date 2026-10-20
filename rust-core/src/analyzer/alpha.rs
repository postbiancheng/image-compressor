//! Alpha coverage of the sample.
//!
//! - Fully opaque: alpha == 255.
//! - Fully transparent: alpha == 0.
//! - Semi-transparent: 1..=254.
//!
//! `transparent_ratio` and `semi_transparent_ratio` are shares of sampled pixels,
//! each in [0, 1]. `has_transparency` is true when either share is non-zero.
//! Binary transparency means some fully transparent pixels and no semi-transparent
//! pixels. Multilevel transparency means the semi-transparent share is non-zero.

#[derive(Clone, Copy, Default)]
pub struct AlphaStats {
    pub samples: u32,
    pub transparent: u32,
    pub semi: u32,
}

impl AlphaStats {
    pub fn observe(&mut self, alpha: u8) {
        self.samples += 1;
        if alpha == 0 {
            self.transparent += 1;
        } else if alpha < 255 {
            self.semi += 1;
        }
    }

    pub fn has_transparency(&self) -> bool {
        self.transparent > 0 || self.semi > 0
    }

    pub fn transparent_ratio(&self) -> f64 {
        share(self.transparent, self.samples)
    }

    pub fn semi_transparent_ratio(&self) -> f64 {
        share(self.semi, self.samples)
    }

    pub fn kind(&self) -> AlphaKind {
        if !self.has_transparency() {
            AlphaKind::Opaque
        } else if self.semi == 0 {
            AlphaKind::Binary
        } else {
            AlphaKind::Multilevel
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AlphaKind {
    Opaque,
    Binary,
    Multilevel,
}

fn share(part: u32, total: u32) -> f64 {
    if total == 0 { 0.0 } else { f64::from(part) / f64::from(total) }
}
