use halo_compress_core::{analyze_rgba, AlphaKind, AnalyzeError};

fn fill(width: u32, height: u32, pixel: impl Fn(u32, u32) -> [u8; 4]) -> Vec<u8> {
    let mut data = vec![0u8; (width as usize) * (height as usize) * 4];
    for y in 0..height {
        for x in 0..width {
            let px = pixel(x, y);
            let offset = ((y * width + x) as usize) * 4;
            data[offset..offset + 4].copy_from_slice(&px);
        }
    }
    data
}

#[test]
fn rejects_invalid_input() {
    assert_eq!(analyze_rgba(&[0, 0, 0, 255], 0, 1), Err(AnalyzeError::EmptyDimension));
    assert_eq!(
        analyze_rgba(&[0, 0, 0, 255], 2, 1),
        Err(AnalyzeError::LengthMismatch { expected: 8, actual: 4 })
    );
    assert!(matches!(analyze_rgba(&[], 1_000_001, 1), Err(AnalyzeError::DimensionTooLarge)));
}

#[test]
fn solid_color_is_simple_and_opaque() {
    let data = fill(64, 64, |_, _| [20, 40, 200, 255]);
    let analysis = analyze_rgba(&data, 64, 64).unwrap();
    assert_eq!(analysis.color_count_estimate, 1);
    assert!(analysis.color_entropy < 0.01);
    assert_eq!(analysis.edge_density, 0.0);
    assert!(!analysis.has_transparency);
    assert_eq!(analysis.transparent_ratio, 0.0);
    assert_eq!(analysis.alpha_kind, AlphaKind::Opaque);
    assert!(analysis.sampled_pixels == 64 * 64);
    assert_ne!(analysis.image_type, "PHOTO");
}

#[test]
fn transparency_kinds() {
    let binary = fill(32, 8, |x, _| if x < 16 { [0, 0, 0, 0] } else { [1, 2, 3, 255] });
    let binary = analyze_rgba(&binary, 32, 8).unwrap();
    assert!(binary.has_transparency);
    assert!((binary.transparent_ratio - 0.5).abs() < 0.02);
    assert_eq!(binary.semi_transparent_ratio, 0.0);
    assert_eq!(binary.alpha_kind, AlphaKind::Binary);

    let semi = fill(16, 16, |_, _| [9, 9, 9, 128]);
    let semi = analyze_rgba(&semi, 16, 16).unwrap();
    assert!((semi.semi_transparent_ratio - 1.0).abs() < f64::EPSILON);
    assert_eq!(semi.alpha_kind, AlphaKind::Multilevel);
}

#[test]
fn hard_edges_score_higher_than_a_flat_field() {
    let flat = fill(128, 128, |_, _| [180, 180, 180, 255]);
    let edges = fill(128, 128, |x, _| if x % 8 < 4 { [0, 0, 0, 255] } else { [255, 255, 255, 255] });
    let flat = analyze_rgba(&flat, 128, 128).unwrap();
    let edges = analyze_rgba(&edges, 128, 128).unwrap();
    assert!(edges.edge_density > flat.edge_density);
    assert!(edges.texture_complexity > flat.texture_complexity);
}

#[test]
fn horizontal_ramp_has_gradient_signal() {
    let ramp = fill(256, 32, |x, _| {
        let v = x as u8;
        [v, v, v, 255]
    });
    let noise = fill(256, 32, |x, y| {
        let v = ((x.wrapping_mul(17) ^ y.wrapping_mul(31)) & 255) as u8;
        [v, v, v, 255]
    });
    let ramp = analyze_rgba(&ramp, 256, 32).unwrap();
    let noise = analyze_rgba(&noise, 256, 32).unwrap();
    assert!(ramp.gradient_score > noise.gradient_score);
    assert!(noise.edge_density > ramp.edge_density);
}

#[test]
fn large_sample_stays_within_budget() {
    let data = vec![255u8; 2000 * 1500 * 4];
    let analysis = analyze_rgba(&data, 2000, 1500).unwrap();
    assert!(analysis.sampled_pixels as u64 <= halo_compress_core::SAMPLE_BUDGET + 1);
    assert_eq!(analysis.color_count_estimate, 1);
}

#[test]
fn small_icon_is_not_reported_as_a_photo() {
    let data = fill(48, 48, |x, y| {
        if x < 8 || y < 8 { [0, 0, 0, 0] } else { [220, 30, 40, 255] }
    });
    let analysis = analyze_rgba(&data, 48, 48).unwrap();
    assert_eq!(analysis.image_type, "ICON");
    assert!(analysis.confidence >= 0.45);
}
