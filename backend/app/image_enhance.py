from PIL import Image, ImageFilter, ImageOps


def enhance_paper_figure(img: Image.Image, strength: str = "normal") -> Image.Image:
    """
    试卷插图扫描件增强（去发黄阴影 + 去背面透印线条/字迹 + 保留正面清晰抗锯齿线条）。
    strength:
      - "normal": 标准去背印（默认，兼顾浅色标注与去背面透墨）
      - "strong": 强力去背印（针对极薄纸张或较深背面透印）
    """
    img = ImageOps.exif_transpose(img)
    gray = img.convert("L")
    w, h = gray.size

    # 1. 估算局部纸张背景亮度（大半径高斯模糊去除灯光阴影与纸色不均）
    blur_radius = max(14, min(w, h) // 10)
    bg = gray.filter(ImageFilter.GaussianBlur(radius=blur_radius))

    # 2. 逐像素背景归一化除法：norm = gray * 255 / bg
    #    正面黑线偏暗，纸底接近 255，背面透印通常落在 180~240 的浅灰区间
    g_bytes = gray.tobytes()
    b_bytes = bg.tobytes()

    if strength == "strong":
        black_point = 118
        white_point = 178
    else:
        black_point = 105
        white_point = 198

    span = max(1, white_point - black_point)
    out = bytearray(len(g_bytes))

    for i in range(len(g_bytes)):
        b_val = b_bytes[i]
        if b_val < 10:
            norm = g_bytes[i]
        else:
            norm = (g_bytes[i] * 255) // b_val
            if norm > 255:
                norm = 255

        if norm >= white_point:
            out[i] = 255
        elif norm <= black_point:
            out[i] = 0
        else:
            # 平滑线性过渡，保留斜线/圆弧/字母的抗锯齿
            out[i] = ((norm - black_point) * 255) // span

    cleaned = Image.frombytes("L", (w, h), bytes(out))

    # 3. 轻度中值去孤立噪点（仅对较大图启用，防止抹掉极细点） + 轻微锐化
    if min(w, h) >= 240:
        cleaned = cleaned.filter(ImageFilter.UnsharpMask(radius=1.0, percent=115, threshold=4))

    return cleaned.convert("RGB")
