//! Alpha error, separate from RGB.
//!
//! `mae` is the mean absolute alpha difference over the sampled pixels.
//! `None` means the original sample has no transparent or semi-transparent pixel,
//! so an alpha score would not describe a transparency edge.
//! `max_error` is the largest absolute alpha difference seen.
//! `edge_error` is the alpha MAE on original pixels whose neighbor alpha differs
//! by at least 32. It is 0 when the sample has no such edge.

#[derive(Clone, Copy, Debug)]
pub struct AlphaError {
    pub mae: Option<f64>,
    pub max_error: f64,
    pub edge_error: f64,
}

pub fn alpha_error(original: &[u8], candidate: &[u8], width: u32, step: usize) -> AlphaError {
    let pixel_count = original.len() / 4;
    let width = width as usize;
    let step = step.max(1);
    let mut abs_sum = 0u64;
    let mut count = 0u64;
    let mut max_error = 0u8;
    let mut edge_sum = 0u64;
    let mut edge_count = 0u64;
    let mut saw_transparency = false;
    let mut index = 0usize;
    while index < pixel_count {
        let offset = index * 4;
        let original_alpha = original[offset + 3];
        let candidate_alpha = candidate[offset + 3];
        if original_alpha < 255 || candidate_alpha < 255 {
            saw_transparency = true;
        }
        let delta = original_alpha.abs_diff(candidate_alpha);
        abs_sum += u64::from(delta);
        count += 1;
        max_error = max_error.max(delta);
        let x = index % width;
        let neighbor = if x + 1 < width { index + 1 } else if index >= width { index - width } else { index };
        if neighbor != index && original[neighbor * 4 + 3].abs_diff(original_alpha) >= 32 {
            edge_sum += u64::from(delta);
            edge_count += 1;
        }
        index += step;
    }
    AlphaError {
        mae: if saw_transparency && count > 0 { Some(abs_sum as f64 / count as f64) } else { None },
        max_error: f64::from(max_error),
        edge_error: if edge_count == 0 { 0.0 } else { edge_sum as f64 / edge_count as f64 },
    }
}
