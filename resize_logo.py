from PIL import Image
import sys
import os
def process_logo(input_path):
    img = Image.open(input_path).convert("RGBA")
    pixels = img.load()
    # 1. 去除透明/背景色边距
    w, h = img.size
    # 取四角像素颜色作为背景色参考
    corners = [pixels[0, 0], pixels[w-1, 0], pixels[0, h-1], pixels[w-1, h-1]]
    bg_r, bg_g, bg_b = corners[0][:3]
    def is_bg(r, g, b, a, tolerance=20):
        # 透明，或颜色与背景色接近
        if a < 10:
            return True
        if (abs(r - bg_r) <= tolerance and
            abs(g - bg_g) <= tolerance and
            abs(b - bg_b) <= tolerance):
            return True
        return False
    # 从四边向内裁剪
    top = 0
    for y in range(h):
        if all(is_bg(*pixels[x, y]) for x in range(w)):
            top += 1
        else:
            break
    bottom = h
    for y in range(h - 1, -1, -1):
        if all(is_bg(*pixels[x, y]) for x in range(w)):
            bottom -= 1
        else:
            break
    left = 0
    for x in range(w):
        if all(is_bg(*pixels[x, y]) for y in range(h)):
            left += 1
        else:
            break
    right = w
    for x in range(w - 1, -1, -1):
        if all(is_bg(*pixels[x, y]) for y in range(h)):
            right -= 1
        else:
            break
    if left >= right or top >= bottom:
        print("错误：图片全为背景色")
        return
    img = img.crop((left, top, right, bottom))
    name, _ = os.path.splitext(input_path)
    cropped_path = f"{name}_cropped.png"
    img.save(cropped_path)
    print(f"已保存裁剪后图片: {cropped_path}  ({img.width}x{img.height})")
    # 2. 将背景色转为透明
    pixels_new = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = pixels_new[x, y]
            if is_bg(r, g, b, a):
                pixels_new[x, y] = (0, 0, 0, 0)
    # 3. 生成16/48/128尺寸logo
    for size in [16, 48, 128]:
        img_copy = img.copy()
        img_copy.thumbnail((size, size), Image.LANCZOS)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        px = (size - img_copy.width) // 2
        py = (size - img_copy.height) // 2
        canvas.paste(img_copy, (px, py))
        out_path = f"{name}{size}.png"
        canvas.save(out_path)
        print(f"已保存{size}x{size}图片: {out_path}")

if __name__ == "__main__":
    
    process_logo("icon.png")