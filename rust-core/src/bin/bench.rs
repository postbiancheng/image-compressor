use std::time::Instant;

use halo_compress_core::analyze_rgba;

fn buffer(width: u32, height: u32, kind: &str) -> Vec<u8> {
    let mut data = vec![0u8; (width as usize) * (height as usize) * 4];
    for y in 0..height {
        for x in 0..width {
            let offset = ((y * width + x) as usize) * 4;
            let pixel = match kind {
                "flat" => [40, 90, 160, 255],
                "edges" => {
                    if x % 8 < 4 { [0, 0, 0, 255] } else { [255, 255, 255, 255] }
                }
                _ => {
                    let v = (x.wrapping_mul(17) ^ y.wrapping_mul(31)) as u8;
                    [v, v.wrapping_mul(3), v.wrapping_mul(5), 255]
                }
            };
            data[offset..offset + 4].copy_from_slice(&pixel);
        }
    }
    data
}

fn time(kind: &str, width: u32, height: u32) {
    let data = buffer(width, height, kind);
    let rounds = 5;
    let mut last = analyze_rgba(&data, width, height).expect("warmup");
    let mut elapsed = 0.0;
    for _ in 0..rounds {
        let start = Instant::now();
        last = analyze_rgba(&data, width, height).expect("analyze");
        elapsed += start.elapsed().as_secs_f64() * 1000.0;
    }
    let analysis = last;
    println!(
        "native\t{kind}\t{width}x{height}\t{:.3}\t{}\t{}",
        elapsed / rounds as f64,
        analysis.image_type,
        analysis.sampled_pixels
    );
}

fn main() {
    time("flat", 1920, 1080);
    time("edges", 1920, 1080);
    time("noise", 1920, 1080);
    time("flat", 2436, 1119);
}
