"""นำภาพที่ Gemini สร้าง (โหลดลง Downloads) เข้าโฟลเดอร์ public/sim-assets พร้อมปรับขนาด/ตัดพื้นเขียว
ใช้:  python tools/import-asset.py <ชื่อไฟล์ไม่ต้องใส่นามสกุล> <tex|obj> [--src ไฟล์ต้นทาง]
  tex = พื้นผิวต่อเนื่อง → 1024x1024 JPG (คุณภาพ 82)
  bg = ภาพพื้นหลังกว้าง → ย่อไม่เกิน 1600 พิกเซล JPG คุณภาพ 78
  obj = ชิ้นส่วนพื้นเขียว #00FF00 → ตัดพื้นเขียวเป็นโปร่งใส ตัดขอบเปล่า ย่อไม่เกิน 512 พิกเซล → PNG
ถ้าไม่ระบุ --src จะใช้ไฟล์ Gemini_Generated_Image_* ที่ใหม่สุดใน Downloads"""
import sys, glob, os
import numpy as np
from PIL import Image

DL = os.path.expanduser('~/Downloads')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sim-assets')

def latest():
    fs = glob.glob(os.path.join(DL, 'Gemini_Generated_Image_*'))
    if not fs: sys.exit('ไม่พบไฟล์ Gemini_Generated_Image_* ใน Downloads')
    return max(fs, key=os.path.getmtime)

def chroma(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = g - np.maximum(r, b)                       # ยิ่งเขียวล้วน ค่ายิ่งสูง
    alpha = np.clip(1.0 - (green - 30.0) / 90.0, 0.0, 1.0)
    # ลดสีเขียวที่เล็ดตามขอบ (despill)
    gl = np.minimum(g, np.maximum(r, b) + 12.0)
    a[..., 1] = np.where(alpha < 1.0, gl, g)
    out = np.dstack([a.clip(0, 255), (alpha * 255)]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

def main():
    args = sys.argv[1:]
    if len(args) < 2: sys.exit(__doc__)
    name, kind = args[0], args[1]
    src = args[args.index('--src') + 1] if '--src' in args else latest()
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(src)
    if kind == 'bg':
        im = im.convert('RGB'); im.thumbnail((1600, 1600), Image.LANCZOS)
        path = os.path.join(OUT, name + '.jpg'); im.save(path, quality=78, optimize=True)
    elif kind == 'tex':
        im = im.convert('RGB').resize((1024, 1024), Image.LANCZOS)
        path = os.path.join(OUT, name + '.jpg'); im.save(path, quality=82, optimize=True)
    else:
        rgba = chroma(im)
        bbox = rgba.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        if bbox: rgba = rgba.crop(bbox)
        rgba.thumbnail((512, 512), Image.LANCZOS)
        path = os.path.join(OUT, name + '.png'); rgba.save(path, optimize=True)
    print('บันทึก', os.path.normpath(path), os.path.getsize(path) // 1024, 'KB', Image.open(path).size, 'จาก', os.path.basename(src))

main()
