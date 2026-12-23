use halo_compress_core::{acceptable, analyze_rgba, compare_rgba, suggest_png, suggest_png_phase2, AnalyzeError};

fn solid(width: u32, height: u32, pixel: [u8; 4]) -> Vec<u8> {
    let mut data = vec![0u8; (width as usize) * (height as usize) * 4];
    for chunk in data.chunks_exact_mut(4) {
        chunk.copy_from_slice(&pixel);
    }
    data
}

#[test]
fn identical_image_is_acceptable() {
    let image = solid(32, 32, [20, 40, 60, 255]);
    let metrics = compare_rgba(&image, &image, 32, 32, false).unwrap();
    assert!((metrics.ssim - 1.0).abs() < 1e-6);
    assert_eq!(metrics.mae, 0.0);
    assert_eq!(metrics.p95_error, 0.0);
    assert!(metrics.alpha_error.is_none());
    assert_eq!(metrics.block_mae_max, 0.0);
    assert_eq!(metrics.block_hot_ratio, 0.0);
    assert!(acceptable(&metrics));
}

#[test]
fn hidden_rgb_does_not_change_the_score() {
    let mut left = solid(16, 16, [0, 0, 0, 0]);
    let mut right = solid(16, 16, [255, 0, 0, 0]);
    for pixel in left.chunks_exact_mut(4).take(8) {
        pixel.copy_from_slice(&[10, 20, 30, 255]);
    }
    for pixel in right.chunks_exact_mut(4).take(8) {
        pixel.copy_from_slice(&[10, 20, 30, 255]);
    }
    let metrics = compare_rgba(&left, &right, 16, 16, false).unwrap();
    assert_eq!(metrics.mae, 0.0);
    assert!(metrics.alpha_error.unwrap() < 1e-9);
}

#[test]
fn alpha_change_is_visible_to_alpha_metrics() {
    let left = solid(16, 16, [10, 20, 30, 255]);
    let right = solid(16, 16, [10, 20, 30, 200]);
    let metrics = compare_rgba(&left, &right, 16, 16, false).unwrap();
    assert!(metrics.alpha_error.unwrap() > 50.0);
    assert!(!acceptable(&metrics));
}

#[test]
fn rejects_mismatched_buffers() {
    let image = solid(4, 4, [1, 2, 3, 255]);
    assert!(matches!(
        compare_rgba(&image, &image[..8], 4, 4, false),
        Err(AnalyzeError::LengthMismatch { .. })
    ));
}

#[test]
fn standard_plan_tries_at_most_three_colors() {
    let image = solid(64, 64, [8, 8, 8, 255]);
    let analysis = analyze_rgba(&image, 64, 64).unwrap();
    let plan = suggest_png(&analysis, false);
    assert!(plan.colors.len() <= 3);
    assert_eq!(plan.max_finalists, 2);
    assert_eq!(plan.oxipng_level, 2);
    assert!(plan.colors.iter().all(|color| (4..=256).contains(color)));
}

#[test]
fn flat_page_tries_six_colors_before_eight() {
    let image = solid(200, 200, [250, 250, 250, 255]);
    let analysis = analyze_rgba(&image, 200, 200).unwrap();
    assert!(analysis.color_entropy < 0.12);
    let plan = suggest_png(&analysis, false);
    assert_eq!(plan.colors[0], 6);
    assert_eq!(suggest_png_phase2(&analysis, false).colors[0], 8);
}

#[test]
fn extreme_plan_can_search_longer() {
    let image = solid(64, 64, [8, 8, 8, 255]);
    let analysis = analyze_rgba(&image, 64, 64).unwrap();
    let plan = suggest_png(&analysis, true);
    assert!(plan.colors.len() > suggest_png(&analysis, false).colors.len());
    assert_eq!(plan.oxipng_level, 6);
    assert_eq!(plan.max_finalists, 4);
}

#[test]
fn low_entropy_transparency_keeps_a_small_palette() {
    let width = 200u32;
    let height = 200u32;
    let mut image = vec![0u8; (width as usize) * (height as usize) * 4];
    for y in 0..height {
        for x in 0..width {
            let pixel = &mut image[((y * width + x) as usize) * 4..((y * width + x) as usize) * 4 + 4];
            if x > 20 && x < 180 && y > 20 && y < 180 {
                pixel.copy_from_slice(&[30, 90, 160, 255]);
            } else if x > 12 && x < 188 && y > 12 && y < 188 {
                pixel.copy_from_slice(&[30, 90, 160, 140]);
            }
        }
    }
    let analysis = analyze_rgba(&image, width, height).unwrap();
    assert!(analysis.semi_transparent_ratio > 0.05);
    assert!(analysis.color_entropy < 0.28);
    let plan = suggest_png(&analysis, false);
    assert!(plan.colors.contains(&24));
    assert!(plan.colors.iter().all(|color| *color >= 24));
    assert!(plan.colors.len() <= 3);
}

#[test]
fn a_small_damaged_region_raises_block_error() {
    let image = solid(64, 64, [240, 240, 240, 255]);
    let mut damaged = image.clone();
    for y in 0..4 {
        for x in 0..40 {
            let offset = ((y * 64 + x) * 4) as usize;
            damaged[offset] = 20;
            damaged[offset + 1] = 20;
            damaged[offset + 2] = 20;
        }
    }
    let metrics = compare_rgba(&image, &damaged, 64, 64, false).unwrap();
    assert!(metrics.mae < 12.0);
    assert!(metrics.block_mae_max > metrics.mae * 2.0);
    assert!(metrics.block_hot_ratio > 0.0);
    assert_eq!(metrics.block_size, 32);
}

#[test]
fn noisy_sample_prefers_a_high_palette_or_lossless_path() {
    let mut image = vec![0u8; 80 * 80 * 4];
    for (index, pixel) in image.chunks_exact_mut(4).enumerate() {
        let value = ((index * 17) % 251) as u8;
        pixel.copy_from_slice(&[value, value.wrapping_mul(3), value.wrapping_mul(9), 255]);
    }
    let analysis = analyze_rgba(&image, 80, 80).unwrap();
    let plan = suggest_png(&analysis, false);
    assert!(plan.prefer_lossless || plan.colors.iter().all(|color| *color >= 64));
}
