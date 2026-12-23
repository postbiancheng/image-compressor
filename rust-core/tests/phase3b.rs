use halo_compress_core::{suggest_advice, suggest_avif, suggest_jpeg, suggest_webp, AlphaKind, ImageAnalysis};

fn analysis(edge: f64, texture: f64, entropy: f64, kind: &'static str) -> ImageAnalysis {
    ImageAnalysis {
        width: 800,
        height: 600,
        color_count_estimate: 1000,
        color_entropy: entropy,
        edge_density: edge,
        texture_complexity: texture,
        gradient_score: 0.0,
        has_transparency: false,
        transparent_ratio: 0.0,
        semi_transparent_ratio: 0.0,
        image_type: kind,
        confidence: 0.0,
        alpha_kind: AlphaKind::Opaque,
        sampled_pixels: 800,
    }
}

#[test]
fn webp_plan_keeps_the_standard_baseline() {
    let ordinary = analysis(0.05, 0.02, 0.1, "UNKNOWN");
    assert_eq!(suggest_webp(&ordinary).qualities, vec![85, 80]);
    let smooth = analysis(0.001, 0.001, 0.05, "UNKNOWN");
    assert_eq!(suggest_webp(&smooth).qualities, vec![85, 75, 80]);
}

#[test]
fn avif_plan_starts_at_the_current_standard() {
    let plan = suggest_avif(&analysis(0.05, 0.02, 0.1, "UNKNOWN"));
    assert_eq!(plan.qualities, vec![50, 40]);
    assert!(plan.qualities.len() <= 3);
}

#[test]
fn advice_ignores_the_class_label() {
    let left = suggest_advice(&analysis(0.02, 0.02, 0.3, "SCREENSHOT"));
    let right = suggest_advice(&analysis(0.02, 0.02, 0.3, "PHOTO"));
    assert_eq!(left, right);
    assert_eq!(left.format, "jpeg");
    assert_eq!(suggest_advice(&analysis(0.001, 0.001, 0.05, "PHOTO")).format, "webp");
    assert_eq!(suggest_advice(&analysis(0.08, 0.02, 0.1, "PHOTO")).format, "png");
}

#[test]
fn jpeg_portrait_skip_does_not_change_an_ordinary_plan() {
    assert_eq!(suggest_jpeg(&analysis(0.05, 0.018, 0.1, "UNKNOWN")).qualities, vec![85, 80, 82]);
}
