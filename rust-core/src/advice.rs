//! Read-only compression suggestion.
//!
//! The label is not used. Callers must not encode from this value unless a
//! separate optimizer flag is on and its own quality gate passes.

use crate::analyzer::ImageAnalysis;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Advice {
    pub format: &'static str,
    pub quality: u8,
}

pub fn suggest_advice(analysis: &ImageAnalysis) -> Advice {
    let smooth = analysis.texture_complexity < 0.002 && analysis.edge_density < 0.002;
    let text_like = analysis.edge_density >= 0.05 && analysis.color_entropy < 0.2;
    if smooth {
        Advice { format: "webp", quality: 75 }
    } else if text_like {
        Advice { format: "png", quality: 0 }
    } else {
        Advice { format: "jpeg", quality: 80 }
    }
}
