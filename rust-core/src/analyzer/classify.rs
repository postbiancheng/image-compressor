//! Heuristic image kind. Scores are not compression quality and must not be used
//! as encoder settings by themselves.
//!
//! Each class score is in [0, 1]. The winning score is `confidence`, except:
//! - below 0.45 the result is `UNKNOWN` and confidence is that low score;
//! - when the best and second-best scores differ by less than 0.08 and the best
//!   is at least 0.45, the result is `MIXED` and confidence is
//!   `1 - (best - second) / 0.08`, so a near-tie is reported as more confidently mixed.

use super::alpha::AlphaStats;
use super::color::ColorStats;
use super::complexity::ComplexityStats;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ImageKind {
    Photo,
    Illustration,
    Screenshot,
    Icon,
    Mixed,
    Unknown,
}

impl ImageKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Photo => "PHOTO",
            Self::Illustration => "ILLUSTRATION",
            Self::Screenshot => "SCREENSHOT",
            Self::Icon => "ICON",
            Self::Mixed => "MIXED",
            Self::Unknown => "UNKNOWN",
        }
    }
}

pub struct Classified {
    pub kind: ImageKind,
    pub confidence: f64,
}

pub fn classify(width: u32, height: u32, color: &ColorStats, complexity: &ComplexityStats, alpha: &AlphaStats) -> Classified {
    let long_side = width.max(height);
    let colors = color.color_count_estimate() as f64;
    let entropy = color.color_entropy();
    let edge = complexity.edge_density();
    let texture = complexity.texture_complexity();
    let gradient = complexity.gradient_score();
    let transparent = alpha.transparent_ratio();
    let semi = alpha.semi_transparent_ratio();

    let variance = (complexity.luminance_variance() / 2500.0).clamp(0.0, 1.0);
    let photo = (clamp01(colors / 2500.0) * 0.35
        + clamp01(entropy / 0.45) * 0.3
        + clamp01(texture / 0.06) * 0.15
        + variance * 0.1
        + if transparent < 0.02 && semi < 0.02 { 0.1 } else { 0.0 })
    .clamp(0.0, 1.0);

    let illustration_scale = if long_side <= 256 { 0.72 } else { 1.0 };
    let illustration = ((clamp01(1.0 - colors / 48.0) * 0.45
        + clamp01(1.0 - entropy / 0.28) * 0.35
        + clamp01(1.0 - texture / 0.08) * 0.2)
        * illustration_scale)
    .clamp(0.0, 1.0);

    let screenshot = (clamp01((edge - 0.08) / 0.25) * 0.4
        + clamp01(1.0 - gradient / 0.35) * 0.2
        + if (0.15..=0.75).contains(&entropy) { 0.2 } else { 0.0 }
        + if long_side >= 480 { 0.2 } else { 0.0 })
    .clamp(0.0, 1.0);

    let icon = (if long_side <= 256 { 0.4 } else { 0.0 }
        + clamp01(1.0 - colors / 24.0) * 0.35
        + if transparent > 0.02 || entropy < 0.25 { 0.25 } else { 0.0 })
    .clamp(0.0, 1.0);

    let mut ranked = [
        (ImageKind::Photo, photo),
        (ImageKind::Illustration, illustration),
        (ImageKind::Screenshot, screenshot),
        (ImageKind::Icon, icon),
    ];
    ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let best = ranked[0];
    let second = ranked[1];
    if best.1 < 0.45 {
        return Classified { kind: ImageKind::Unknown, confidence: best.1 };
    }
    if best.1 - second.1 < 0.08 {
        let confidence = (1.0 - (best.1 - second.1) / 0.08).clamp(0.0, 1.0);
        return Classified { kind: ImageKind::Mixed, confidence };
    }
    Classified { kind: best.0, confidence: best.1 }
}

fn clamp01(value: f64) -> f64 {
    value.clamp(0.0, 1.0)
}
