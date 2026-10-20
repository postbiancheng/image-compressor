//! JPEG quality prediction from continuous image features.
//!
//! The plan always starts with quality 85, the current product baseline.
//! The second value is the one extra encode a standard search should try.
//! A third value, when present, is only a rescue quality. The JavaScript
//! search encodes it when the prediction misses the existing quality gate,
//! and never encodes it merely because a lower number might be smaller.
//!
//! Thresholds come from the Phase 3A per-image results, not from class labels.
//! On that set, texture below 0.002 and edge density below 0.002 matched the
//! images whose Q78 file still passed the Q85-relative gate. Edge density at
//! least 0.06, texture at least 0.02, and color entropy at least 0.22 matched
//! the images whose Q80 file missed that gate while Q82 still passed.
//! Image area did not separate those two groups.

use crate::analyzer::ImageAnalysis;

#[derive(Clone, Debug, PartialEq)]
pub struct JpegPlan {
    pub qualities: Vec<u8>,
}

pub fn suggest_jpeg(analysis: &ImageAnalysis) -> JpegPlan {
    let smooth = analysis.texture_complexity < 0.002 && analysis.edge_density < 0.002;
    let detailed = analysis.edge_density >= 0.06
        && analysis.texture_complexity >= 0.02
        && analysis.color_entropy >= 0.22;
    let predicted = if smooth {
        78
    } else if detailed {
        82
    } else {
        80
    };
    let mut qualities = vec![85, predicted];
    // Portraits in the photo set have entropy at least 0.55 and almost no
    // edges. Both Q80 and Q82 miss the existing gate, so a rescue encode
    // cannot beat Q85. The Phase 3A set has no image in this band.
    let portrait = analysis.color_entropy >= 0.55 && analysis.edge_density < 0.02;
    if predicted == 80 && !portrait {
        qualities.push(82);
    } else if predicted == 78 {
        qualities.push(80);
    }
    JpegPlan { qualities }
}
