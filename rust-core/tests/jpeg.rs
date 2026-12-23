use halo_compress_core::{analyze_rgba, suggest_jpeg, AlphaKind, ImageAnalysis};

fn solid(width: u32, height: u32, pixel: [u8; 4]) -> Vec<u8> {
    let mut data = vec![0u8; (width as usize) * (height as usize) * 4];
    for chunk in data.chunks_exact_mut(4) {
        chunk.copy_from_slice(&pixel);
    }
    data
}

#[test]
fn every_plan_starts_with_the_current_baseline() {
    let image = solid(200, 200, [240, 240, 240, 255]);
    let analysis = analyze_rgba(&image, 200, 200).unwrap();
    let plan = suggest_jpeg(&analysis);
    assert_eq!(plan.qualities[0], 85);
    assert!(plan.qualities.len() <= 3);
    assert!(plan.qualities.iter().all(|quality| [75, 78, 80, 82, 85].contains(quality)));
}

#[test]
fn dense_lines_stay_near_the_baseline() {
    let width = 160u32;
    let height = 160u32;
    let mut image = solid(width, height, [255, 255, 255, 255]);
    for y in 0..height {
        for x in 0..width {
            if x % 3 == 0 {
                let index = ((y * width + x) * 4) as usize;
                image[index] = 0;
                image[index + 1] = 0;
                image[index + 2] = 0;
            }
        }
    }
    let analysis = analyze_rgba(&image, width, height).unwrap();
    let plan = suggest_jpeg(&analysis);
    assert!(analysis.edge_density >= 0.08, "edge {}", analysis.edge_density);
    assert!(!plan.qualities.contains(&75));
    assert!(!plan.qualities.contains(&78));
    assert_eq!(plan.qualities[0], 85);
}

#[test]
fn prediction_follows_the_phase3a_split() {
    let smooth = analysis(0.001, 0.001, 0.05);
    assert_eq!(suggest_jpeg(&smooth).qualities, vec![85, 78, 80]);
    let ordinary = analysis(0.05, 0.018, 0.10);
    assert_eq!(suggest_jpeg(&ordinary).qualities, vec![85, 80, 82]);
    let detailed = analysis(0.07, 0.025, 0.33);
    assert_eq!(suggest_jpeg(&detailed).qualities, vec![85, 82]);
}

fn analysis(edge: f64, texture: f64, entropy: f64) -> ImageAnalysis {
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
        image_type: "UNKNOWN",
        confidence: 0.0,
        alpha_kind: AlphaKind::Opaque,
        sampled_pixels: 800,
    }
}

#[test]
fn a_high_entropy_portrait_does_not_schedule_a_rescue() {
    let portrait = analysis(0.01, 0.014, 0.59);
    assert_eq!(suggest_jpeg(&portrait).qualities, vec![85, 80]);
    let ordinary = analysis(0.05, 0.018, 0.59);
    assert_eq!(suggest_jpeg(&ordinary).qualities, vec![85, 80, 82]);
}

#[test]
fn a_flat_image_may_try_78_but_not_75() {
    let image = solid(200, 200, [240, 240, 240, 255]);
    let analysis = analyze_rgba(&image, 200, 200).unwrap();
    assert!(analysis.texture_complexity < 0.025);
    let plan = suggest_jpeg(&analysis);
    assert!(plan.qualities.contains(&78));
    assert!(!plan.qualities.contains(&75));
}
