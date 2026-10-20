//! WebP quality order from the fixed-quality probe.
//!
//! 85 is the current standard encode. 80 stayed within about 0.002 SSIM and
//! 0.8 edge MAE of that file on text. 75 crossed 0.004 SSIM on the same page.
//! A nearly smooth image may try 75, with 80 only as a rescue.

use crate::analyzer::ImageAnalysis;

#[derive(Clone, Debug, PartialEq)]
pub struct WebpPlan {
    pub qualities: Vec<u8>,
}

pub fn suggest_webp(analysis: &ImageAnalysis) -> WebpPlan {
    let smooth = analysis.texture_complexity < 0.002 && analysis.edge_density < 0.002;
    let qualities = if smooth { vec![85, 75, 80] } else { vec![85, 80] };
    WebpPlan { qualities }
}
