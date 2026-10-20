import struct
import sys
from PIL import Image

image = Image.open(sys.argv[1]).convert("RGBA")
width, height = image.size
sys.stdout.buffer.write(struct.pack("<II", width, height))
sys.stdout.buffer.write(image.tobytes())
