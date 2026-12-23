export const sizeOptions = [
  { value: 'original', label: '原尺寸', description: '不改变图片宽高，仅进行压缩' },
  { value: 'custom', label: '最长边', description: '限制最长边，另一边等比缩放' },
  { value: 'width', label: '固定宽度', description: '固定宽度，高度等比缩放' },
  { value: 'height', label: '固定高度', description: '固定高度，宽度等比缩放' },
  { value: 'short', label: '固定短边', description: '固定短边，长边等比缩放' },
  { value: 'long', label: '固定长边', description: '固定长边，短边等比缩放' },
  { value: 'crop-ratio', label: '按比例裁剪', description: '裁剪为指定比例，居中保留画面' },
  { value: 'crop-size', label: '按尺寸裁剪', description: '裁剪为指定宽高，居中保留画面' },
]
