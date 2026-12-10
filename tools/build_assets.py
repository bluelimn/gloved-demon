"""게임 그림 만들기 (설계서 8.4). `npm run assets` 로 돌린다.

읽는 곳
  - art_orders/완성/<키>.png : 다른 PC에서 ChatGPT로 그려 온 그림(이름 끝이 _old 인 파일은 쓰지 않는다)
  - ../img/<번호>.png        : 원작 삽화
쓰는 곳
  - img/<종류>/<키>.webp, img/manifest.json, code/public/icons/*.png

규칙
  - 장면(cg)·배경(bg): 가운데를 5:3 으로 자르고(3:2 원본은 위아래가 5%씩 잘림) 가로 2000 이하로 줄여 WebP.
    frame 이 붙은 세로 그림은 자르지 않고 「액자」(흐린 확대 바탕 + 가운데 원본)로 만든다.
  - 초상화: 2:3 그대로 800×1200 으로 줄여 투명 WebP.
  - 표정 편집 그림(alphaFrom): ChatGPT 가 투명 배경을 검게 채워 돌려주므로, 기본 초상화의 투명 윤곽을 그대로 씌운다.
    윤곽 안쪽(불투명)은 편집 그림의 색, 가장자리(반투명)는 기본 초상화의 색을 쓴다. 두 그림이 어긋나 있으면 경고한다.
  - 원본이 없는 키는 manifest 에 넣지 않는다 — 게임이 임시 그림(실루엣·어두운 바탕)을 대신 보여 준다.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

GAME = Path(__file__).resolve().parent.parent
ART = GAME / "art_orders" / "완성"
NOVEL = GAME.parent / "img"
OUT = GAME / "img"
ICONS = GAME / "code" / "public" / "icons"

CG_MAX_W = 2000
PORTRAIT_SIZE = (800, 1200)
WEBP_Q = {"cg": 82, "bg": 82, "portrait": 88}


def art_path(name: str) -> Path | None:
    p = ART / f"{name}.png"
    return p if p.exists() else None


def crop_5_3(img: Image.Image) -> Image.Image:
    w, h = img.size
    target = 5 / 3
    if w / h > target:
        nw = round(h * target)
        x = (w - nw) // 2
        return img.crop((x, 0, x + nw, h))
    nh = round(w / target)
    y = (h - nh) // 2
    return img.crop((0, y, w, y + nh))


def save_webp(img: Image.Image, dest: Path, quality: int) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    img.save(dest, "WEBP", quality=quality, method=6)


def make_scene(src: Path, dest: Path, quality: int, frame: bool = False) -> Image.Image:
    img = Image.open(src).convert("RGB")
    if frame and img.width < img.height:
        img = framed_5_3(img)
    else:
        img = crop_5_3(img)
    if img.width > CG_MAX_W:
        img = img.resize((CG_MAX_W, round(CG_MAX_W * 3 / 5)), Image.LANCZOS)
    save_webp(img, dest, quality)
    return img


def framed_5_3(img: Image.Image) -> Image.Image:
    """세로 그림은 많이 잘리므로 「액자」로: 같은 그림을 흐리게 확대해 깔고, 가운데에 원본 전체를 놓는다."""
    h = img.height
    w = round(h * 5 / 3)
    back = crop_5_3(img).resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(h * 0.03))
    back = Image.blend(back, Image.new("RGB", back.size, (0, 0, 0)), 0.45)
    back.paste(img, ((w - img.width) // 2, 0))
    return back


def fit_portrait(img: Image.Image) -> Image.Image:
    return img.resize(PORTRAIT_SIZE, Image.LANCZOS) if img.size != PORTRAIT_SIZE else img


def apply_base_alpha(edit: Image.Image, base: Image.Image, key: str) -> Image.Image:
    if edit.size != base.size:
        edit = edit.resize(base.size, Image.LANCZOS)
    b = np.asarray(base.convert("RGBA"))
    e = np.asarray(edit.convert("RGB"))
    alpha = b[..., 3]
    solid = alpha >= 250
    if solid.any():
        diff = np.abs(b[..., :3].astype(int) - e.astype(int)).sum(-1)[solid].mean()
        if diff > 80:
            print(f"  ! {key}: 기본 초상화와 많이 다르다(평균 차이 {diff:.0f}) — 자세가 바뀌었는지 확인")
    rgb = np.where(solid[..., None], e, b[..., :3])
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA")


def has_transparency(img: Image.Image) -> bool:
    if img.mode != "RGBA":
        return False
    return int(np.asarray(img)[..., 3].min()) < 200


def make_icons(base_portrait: Path) -> None:
    img = Image.open(base_portrait).convert("RGBA")
    a = np.asarray(img)[..., 3]
    rows = np.where(a.max(1) > 0)[0]
    top = int(rows.min()) if rows.size else 0
    w, h = img.size
    side = int(w * 0.46)
    head_cols = np.where(a[top : top + side].max(0) > 0)[0]
    cx = int(head_cols.mean()) if head_cols.size else w // 2
    x0 = max(0, min(w - side, cx - side // 2))
    face = img.crop((x0, top, x0 + side, top + side))

    def icon(size: int, pad: float) -> Image.Image:
        bg = Image.new("RGBA", (size, size), (11, 10, 9, 255))
        glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse(
            (size * 0.12, size * 0.1, size * 0.88, size * 0.86), fill=(196, 150, 86, 110)
        )
        bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.08)))
        inner = int(size * (1 - pad * 2))
        f = face.resize((inner, inner), Image.LANCZOS)
        bg.alpha_composite(f, (int(size * pad), int(size * pad)))
        return bg

    ICONS.mkdir(parents=True, exist_ok=True)
    icon(512, 0.04).save(ICONS / "icon-512.png")
    icon(192, 0.04).save(ICONS / "icon-192.png")
    icon(512, 0.16).save(ICONS / "icon-512-maskable.png")
    icon(180, 0.04).convert("RGB").save(ICONS / "apple-touch-icon.png")
    icon(64, 0.02).save(ICONS / "favicon.png")


def main() -> int:
    sources: dict = json.loads((OUT / "sources.json").read_text(encoding="utf-8"))
    images: dict[str, dict] = {}
    missing: list[str] = []
    later: list[str] = []
    for key, spec in sources.items():
        if key.startswith("_"):
            continue
        if spec.get("later"):
            if art_path(spec.get("art", "")):
                later.append(key)
            continue
        kind = spec["kind"]
        src = art_path(spec["art"]) if spec.get("art") else None
        if src is None and spec.get("novel"):
            p = NOVEL / spec["novel"]
            src = p if p.exists() else None
        if src is None:
            missing.append(key)
            continue
        folder = "portrait" if kind == "portrait" else kind
        dest = OUT / folder / f"{key}.webp"
        if kind in ("cg", "bg"):
            out = make_scene(src, dest, WEBP_Q[kind], frame=bool(spec.get("frame")))
        elif kind == "portrait":
            img = Image.open(src)
            if spec.get("alphaFrom"):
                base = art_path(spec["alphaFrom"])
                if base is None:
                    missing.append(key)
                    continue
                img = apply_base_alpha(img, Image.open(base), key)
            elif not has_transparency(img.convert("RGBA")):
                print(f"  ! {key}: 배경이 투명하지 않다 — 그대로 쓴다(나중에 배경 지우기)")
            out = fit_portrait(img.convert("RGBA"))
            save_webp(out, dest, WEBP_Q["portrait"])
        else:
            missing.append(key)
            continue
        images[key] = {"file": f"{folder}/{key}.webp", "w": out.width, "h": out.height}
        print(f"  {key:32s} ← {src.name}")

    manifest = {"images": dict(sorted(images.items()))}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    base = art_path("portrait.chail.base")
    if base:
        make_icons(base)
        print("  아이콘 ← portrait.chail.base")

    print(f"\n완료: {len(images)}개 · 아직 없음 {len(missing)}개 · 다음 단계에서 처리 {len(later)}개")
    if later:
        print("  다음 단계(G2 이후): " + ", ".join(later))
    return 0


if __name__ == "__main__":
    sys.exit(main())
