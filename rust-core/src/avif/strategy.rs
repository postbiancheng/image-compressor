//! AVIF quality order from the fixed-quality probe.
//!
//! The current standard encode is quality 50 at speed 6. Quality 60 is larger.
//! Quality 40 is the only smaller candidate. It is kept only after the decoded
//! file passes the JavaScript comparison against quality 50.

use crate::analyzer::ImageAnalysis;

#[derive(Clone, Debug, PartialEq)]
pub struct AvifPlan {
    pub qualities: Vec<u8>,
}

pub fn suggest_avif(_analysis: &ImageAnalysis) -> AvifPlan {
    AvifPlan { qualities: vec![50, 40] }
}
