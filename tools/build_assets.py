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
  - 묶음 그림(sheet): 한 장에 여러 개를 그린 그림(소품 6개, 조연 4명)을 칸(grid)대로 잘라 keys 의 이름으로 낸다.
    ChatGPT 는 「투명 배경」을 체크무늬로 그려 오기도 하므로, 테두리에 이어진 밝은 무채색(체크무늬·회색)을 지운다.
  - 말(token.<인물>): 전투판의 둥근 말. 초상화의 얼굴 부분을 둥글게 잘라 자동으로 만든다(그림을 따로 그리지 않음).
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
PROP_SIZE = 256
TOKEN_SIZE = 256
WEBP_Q = {"cg": 82, "bg": 82, "portrait": 88, "prop": 88, "token": 88}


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


def remove_flat_background(img: Image.Image, props: bool = False) -> Image.Image:
    """
    밝은 무채색 바탕(체크무늬·밝은 회색)을 투명하게. 이미 투명하면 그대로.
      1) 테두리에서 이어지는 밝은 무채색을 모두 지운다(그러데이션도 따라간다).
      2) 머리카락 사이처럼 테두리와 끊긴 바탕 조각은, 테두리에서 가장 흔한 두 색과 아주 가깝고 크기가 큰 것만 지운다
         (물체의 작은 하이라이트는 남는다). 소품(props)은 밝은 무채색 덩어리를 모두 바탕으로 본다(나무·쇠라서).
    """
    rgba = img.convert("RGBA")
    if has_transparency(rgba):
        return rgba
    a = np.asarray(rgba).copy()
    rgb = a[..., :3].astype(np.int16)
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    loose = (mn > 170) & ((mx - mn) < 20)

    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    q = (border // 8) * 8 + 4
    colors, counts = np.unique(q.reshape(-1, 3), axis=0, return_counts=True)
    top = colors[np.argsort(counts)[::-1][:2]]
    near = np.zeros(loose.shape, dtype=bool)
    for c in top:
        near |= np.abs(rgb - c).sum(-1) < 20
    # 바탕은 거의 완전한 무채색이다(창백한 피부는 붉은 기가 있어 남는다)
    tight = (near | props) & loose & ((mx - mn) < (12 if props else 8))

    reached = np.zeros_like(loose)
    reached[0, :] = loose[0, :]
    reached[-1, :] = loose[-1, :]
    reached[:, 0] = loose[:, 0]
    reached[:, -1] = loose[:, -1]
    while True:
        grown = reached.copy()
        grown[1:, :] |= reached[:-1, :]
        grown[:-1, :] |= reached[1:, :]
        grown[:, 1:] |= reached[:, :-1]
        grown[:, :-1] |= reached[:, 1:]
        grown &= loose
        if (grown == reached).all():
            break
        reached = grown
    blobs = Image.fromarray((tight * 255).astype(np.uint8), "L").filter(ImageFilter.MinFilter(5 if props else 9)).filter(ImageFilter.MaxFilter(7 if props else 11))
    pockets = (np.asarray(blobs) > 0) & loose
    alpha = np.where(reached | pockets, 0, 255).astype(np.uint8)
    # 가장자리에 남은 밝은 테를 한 겹 깎고 살짝 흐리게
    mask = Image.fromarray(alpha, "L").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.fromarray(a, "RGBA")
    out.putalpha(mask)
    return out


def fit_center(img: Image.Image, size: tuple[int, int], anchor_bottom: bool = False, pad: float = 0.04) -> Image.Image:
    """투명한 테두리를 잘라 내고 size 안에 비율을 지켜 넣는다(가운데, 또는 아래 가운데)."""
    bbox = img.getchannel("A").point(lambda v: 255 if v > 30 else 0).getbbox()
    if bbox:
        img = img.crop(bbox)
    w, h = size
    k = min(w * (1 - pad * 2) / img.width, h * (1 - pad * 2) / img.height)
    img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    x = (w - img.width) // 2
    y = h - img.height if anchor_bottom else (h - img.height) // 2
    canvas.alpha_composite(img, (x, y))
    return canvas


def split_sheet(src: Path, spec: dict) -> list[tuple[str, Image.Image]]:
    """묶음 그림을 칸대로 잘라 (키, 그림) 목록으로. as = portrait 이면 초상화 규격(아래 가운데 정렬)."""
    sheet = remove_flat_background(Image.open(src), props=spec.get("as") != "portrait")
    cols, rows = spec["grid"]
    cw, ch = sheet.width / cols, sheet.height / rows
    out = []
    for i, key in enumerate(spec["keys"]):
        if not key:
            continue
        c, r = i % cols, i // cols
        cell = sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
        if spec.get("as") == "portrait":
            out.append((key, fit_center(cell, PORTRAIT_SIZE, anchor_bottom=True, pad=0.0)))
        else:
            out.append((key, fit_center(cell, (PROP_SIZE, PROP_SIZE))))
    return out


def head_crop(img: Image.Image, ratio: float = 0.46) -> Image.Image:
    """
    초상화에서 얼굴 부분(위쪽 정사각형). 머리 위의 가는 것(뿔·나비·나뭇가지)에 끌려 올라가지 않게,
    가로로 어느 정도 차는 첫 줄을 머리 꼭대기로 본다.
    """
    a = np.asarray(img.convert("RGBA"))[..., 3]
    w, _ = img.size
    cover = (a > 40).sum(1) / w
    rows = np.where(cover > 0.12)[0]
    top = int(rows.min()) if rows.size else 0
    side = int(w * ratio)
    head_cols = np.where(a[top : top + side // 2].max(0) > 40)[0]
    cx = int(np.median(head_cols)) if head_cols.size else w // 2
    x0 = max(0, min(w - side, cx - side // 2))
    y0 = max(0, top - int(side * 0.08))
    return img.crop((x0, y0, x0 + side, y0 + side))


def make_token(portrait: Image.Image, dest: Path) -> Image.Image:
    """전투판의 둥근 말: 얼굴을 둥글게 잘라 어두운 바탕 위에(투명한 곳이 판에 비치지 않게)."""
    s = TOKEN_SIZE
    face = head_crop(portrait).convert("RGBA").resize((s, s), Image.LANCZOS)
    base = Image.new("RGBA", (s, s), (38, 32, 27, 255))
    base.alpha_composite(face)
    big = Image.new("L", (s * 4, s * 4), 0)
    ImageDraw.Draw(big).ellipse((6, 6, s * 4 - 6, s * 4 - 6), fill=255)
    base.putalpha(big.resize((s, s), Image.LANCZOS))
    save_webp(base, dest, WEBP_Q["token"])
    return base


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
    bases: dict[str, Image.Image] = {}
    missing: list[str] = []
    later: list[str] = []

    def record(key: str, folder: str, out: Image.Image, note: str) -> None:
        images[key] = {"file": f"{folder}/{key}.webp", "w": out.width, "h": out.height}
        print(f"  {key:32s} ← {note}")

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
        if kind == "sheet":
            for sub, img in split_sheet(src, spec):
                folder = sub.split(".")[0]
                save_webp(img, OUT / folder / f"{sub}.webp", WEBP_Q[folder])
                record(sub, folder, img, f"{src.name} (묶음)")
                if folder == "portrait" and sub.endswith(".base"):
                    bases[sub] = img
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
                print(f"  ! {key}: 배경이 투명하지 않다 — 밝은 단색·체크무늬 바탕을 지운다")
                img = remove_flat_background(img)
            out = fit_portrait(img.convert("RGBA"))
            save_webp(out, dest, WEBP_Q["portrait"])
            if key.endswith(".base"):
                bases[key] = out
        else:
            missing.append(key)
            continue
        record(key, folder, out, src.name)

    for key, img in sorted(bases.items()):
        who = key.split(".")[1]
        tkey = f"token.{who}"
        out = make_token(img, OUT / "token" / f"{tkey}.webp")
        record(tkey, "token", out, f"{key} (얼굴)")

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
