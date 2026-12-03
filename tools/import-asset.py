"""นำภาพที่ Gemini สร้าง (โหลดลง Downloads) เข้าโฟลเดอร์ public/sim-assets พร้อมปรับขนาด/ตัดพื้นเขียว
ใช้:  python tools/import-asset.py <ชื่อไฟล์ไม่ต้องใส่นามสกุล> <tex|obj> [--src ไฟล์ต้นทาง]
  tex = พื้นผิวต่อเนื่อง → 1024x1024 JPG (คุณภาพ 82)
  bg = ภาพพื้นหลังกว้าง → ย่อไม่เกิน 1600 พิกเซล JPG คุณภาพ 78
  objw = ชิ้นส่วนพื้นขาว/เทาอ่อนล้วน → ตัดพื้นเฉพาะส่วนที่ต่อกับขอบภาพ (flood fill) เป็นโปร่งใส ตัดขอบเปล่า ย่อไม่เกิน 512 พิกเซล → PNG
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

def chroma_white(im):
    """ตัดพื้นขาว/เทาอ่อน: พิกเซลสว่างและไม่มีสี ที่ต่อเนื่องกับขอบภาพ = พื้นหลัง (ส่วนสว่างของวัตถุที่ไม่ต่อกับขอบจะไม่ถูกตัด) — ใช้ numpy+PIL เท่านั้น (ไม่ต้องมี scipy)"""
    from PIL import ImageFilter
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    mn = a.min(axis=2); sat = a.max(axis=2) - mn
    cand = (mn >= 222) & (sat <= 14)
    bg = np.zeros_like(cand); bg[0, :] = cand[0, :]; bg[-1, :] = cand[-1, :]; bg[:, 0] = cand[:, 0]; bg[:, -1] = cand[:, -1]
    while True:   # แผ่จากขอบภาพเข้าไปในพิกเซลพื้นหลังที่ติดกัน (4 ทิศ) จนไม่ขยายอีก
        n = bg.copy(); n[1:, :] |= bg[:-1, :]; n[:-1, :] |= bg[1:, :]; n[:, 1:] |= bg[:, :-1]; n[:, :-1] |= bg[:, 1:]; n &= cand
        if (n == bg).all(): break
        bg = n
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(0.8))
    out = np.dstack([a.clip(0, 255), np.asarray(alpha).astype(np.float32)]).astype(np.uint8)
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
        rgba = chroma_white(im) if kind == 'objw' else chroma(im)
        bbox = rgba.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        if bbox: rgba = rgba.crop(bbox)
        rgba.thumbnail((512, 512), Image.LANCZOS)
        path = os.path.join(OUT, name + '.png'); rgba.save(path, optimize=True)
    print('บันทึก', os.path.normpath(path), os.path.getsize(path) // 1024, 'KB', Image.open(path).size, 'จาก', os.path.basename(src))

main()
