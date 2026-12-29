"""게임 그림 만들기 (설계서 8.4). `npm run assets` 로 돌린다.

읽는 곳
  - art_orders/완성/<키>.png : 다른 PC에서 ChatGPT로 그려 온 그림(이름 끝이 _old 인 파일은 쓰지 않는다)
  - ui_orders/완성/<키>.png  : 화면 그림(틀·아이콘·바닥·탑·지도, 다른 계정으로 따로 주문, 설계서 8.5)
  - ../img/<번호>.png        : 원작 삽화
쓰는 곳
  - img/<종류>/<키>.webp, img/manifest.json, code/public/icons/*.png

규칙
  - 장면(cg)·배경(bg): 가운데를 5:3 으로 자르고(3:2 원본은 위아래가 5%씩 잘림) 가로 2000 이하로 줄여 WebP.
    frame 이 붙은 세로 그림은 자르지 않고 「액자」(흐린 확대 바탕 + 가운데 원본)로 만든다.
  - 초상화: 2:3 그대로 800×1200 으로 줄여 투명 WebP.
  - 표정 편집 그림(alphaFrom): ChatGPT 가 투명 배경을 검게 채워 돌려주므로, 기본 초상화의 투명 윤곽을 그대로 씌운다(기본 초상화가 단색 바탕이면 먼저 지운다).
    윤곽 안쪽(불투명)은 편집 그림의 색, 가장자리(반투명)는 기본 초상화의 색을 쓴다. 두 그림이 어긋나 있으면 경고한다.
    자세가 크게 바뀐(평균 차이 > 80) 밝은 단색 바탕 그림은 기본 윤곽 대신 그 바탕을 직접 지운다.
  - 검은 바탕 그림(darkBg): 기본 윤곽을 씌우지 않고, 테두리에 이어진 새까만 바탕을 직접 지운다(인물의 크기 · 자리가 기본 초상화와 달라 윤곽이 맞지 않을 때).
  - 원본이 없는 키는 manifest 에 넣지 않는다 — 게임이 임시 그림(실루엣·어두운 바탕)을 대신 보여 준다.
  - 묶음 그림(sheet): 한 장에 여러 개를 그린 그림(소품 6개, 조연 4명)을 칸(grid)대로 잘라 keys 의 이름으로 낸다.
    ChatGPT 는 「투명 배경」을 체크무늬로 그려 오기도 하므로, 테두리에 이어진 밝은 무채색(체크무늬·회색)을 지운다.
    화면 그림 묶음: 틀(trim, 비율 그대로) · 아이콘(size) · 바닥(opaque, 칸 안쪽만) · 탑. 키 앞부분이 폴더(ui/icon/tile/tower).
  - 말(token.<인물>): 전투판의 둥근 말. 초상화의 얼굴 부분을 둥글게 잘라 자동으로 만든다(그림을 따로 그리지 않음).
  - 문양(symbol): 바탕을 지우고 512×512 안에 넣는다(ui/).

그림 받기(설계서 12.5) — 그림이 올 때마다 이것 하나만 돌린다
  - 완성/ 의 png·webp·jpg 를 읽는다(대소문자 무관). 이름이 주문서에 없으면 가장 비슷한 저장 이름을 알려 준다.
  - tools/art_state.json 과 비교해 새로 들어온 그림 · 바뀐 그림을 보고한다.
  - art_orders · ui_orders 의 00_먼저_읽기.md 진행표의 상태(대기 → 완료 → 적용)를 고친다.
  - 새로 들어온·바뀐 그림을 게임에서 쓰는 모양으로 모아 art_orders/확인/ 에 확인용 그림(jpg)을 만든다. --all 이면 전부.
  - manifest 에 받은 그림 수(art.received / art.total)를 적는다(타이틀에 「그림 n/56」).

그림마다 조정(sources.json, 그림을 다시 그리지 않고 고칠 때)
  - focus: [x, y] (0~1)  장면·배경을 5:3 으로 자를 때 남길 곳의 가운데. 기본은 [0.5, 0.5].
  - face: [x, y, 크기] (0~1, 크기는 그림 너비에 대한 비율)  말(token)로 쓸 얼굴의 가운데와 크기.
    묶음 그림은 face: { "<키>": [x, y, 크기] }.
  - boxes: { "<키>": [x0, y0, x1, y1] } (0~1)  묶음 그림에서 칸 대신 쓸 네모.
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

GAME = Path(__file__).resolve().parent.parent
ART = GAME / "art_orders" / "완성"
README = GAME / "art_orders" / "00_먼저_읽기.md"
# 화면 그림(틀·아이콘·바닥·탑·지도)은 다른 계정으로 따로 주문한다(설계서 8.5). 이름이 겹치지 않으므로 같은 목록으로 읽는다.
UI_ART = GAME / "ui_orders" / "완성"
UI_README = GAME / "ui_orders" / "00_먼저_읽기.md"
CHECK = GAME / "art_orders" / "확인"
STATE = GAME / "tools" / "art_state.json"
NOVEL = GAME.parent / "img"
OUT = GAME / "img"
ICONS = GAME / "code" / "public" / "icons"

EXTS = (".png", ".webp", ".jpg", ".jpeg")
CG_MAX_W = 2000
# 화면 그림 「지도」(디펜스 판 · 미니게임 길 · 양피지, 설계서 8.5): 비율을 자르지 않고 게임이 판 크기에 맞춰 잘라 쓴다
MAP_MAX_W = 1600
PORTRAIT_SIZE = (800, 1200)
PROP_SIZE = 256
TOKEN_SIZE = 256
SYMBOL_SIZE = 512
WEBP_Q = {"cg": 82, "bg": 82, "map": 84, "portrait": 88, "prop": 88, "token": 88, "ui": 90, "icon": 90, "tile": 86, "tower": 88}

ART_FILES: dict[str, Path] = {}
WARNINGS: list[str] = []


def warn(key: str, msg: str) -> None:
    WARNINGS.append(f"{key}: {msg}")


def scan_art() -> dict[str, Path]:
    """완성/ 의 그림: 이름(확장자 뺀 것) → 경로. _old 는 빼고, 같은 이름이 여럿이면 png → webp → jpg 순."""
    found: dict[str, Path] = {}
    for folder in (ART, UI_ART):
        if not folder.exists():
            continue
        for p in sorted(folder.iterdir()):
            ext = p.suffix.lower()
            if not p.is_file() or ext not in EXTS:
                continue
            stem = p.name[: -len(p.suffix)]
            if stem.endswith("_old"):
                continue
            prev = found.get(stem)
            if prev is None or EXTS.index(ext) < EXTS.index(prev.suffix.lower()):
                found[stem] = p
    return found


def art_path(name: str) -> Path | None:
    return ART_FILES.get(name)


def crop_5_3(img: Image.Image, focus: list[float] | None = None) -> Image.Image:
    w, h = img.size
    target = 5 / 3
    if w / h > target:
        nw = round(h * target)
        x = (w - nw) // 2 if not focus else max(0, min(w - nw, round(focus[0] * w - nw / 2)))
        return img.crop((x, 0, x + nw, h))
    nh = round(w / target)
    y = (h - nh) // 2 if not focus else max(0, min(h - nh, round(focus[1] * h - nh / 2)))
    return img.crop((0, y, w, y + nh))


def save_webp(img: Image.Image, dest: Path, quality: int) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    img.save(dest, "WEBP", quality=quality, method=6)


def make_scene(src: Path, dest: Path, quality: int, frame: bool = False, focus: list[float] | None = None) -> Image.Image:
    img = Image.open(src).convert("RGB")
    if frame and img.width < img.height:
        img = framed_5_3(img)
    else:
        img = crop_5_3(img, focus)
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
    """800×1200 으로. 2:3 이 아니면 늘이지 않고 비율을 지켜 아래 가운데에 놓는다(남는 곳은 투명)."""
    if img.size == PORTRAIT_SIZE:
        return img
    w, h = PORTRAIT_SIZE
    if abs(img.width / img.height - w / h) < 0.02:
        return img.resize(PORTRAIT_SIZE, Image.LANCZOS)
    k = min(w / img.width, h / img.height)
    small = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", PORTRAIT_SIZE, (0, 0, 0, 0))
    canvas.alpha_composite(small.convert("RGBA"), ((w - small.width) // 2, h - small.height))
    return canvas


def apply_base_alpha(edit: Image.Image, base: Image.Image, key: str) -> Image.Image:
    if abs(edit.width / edit.height - base.width / base.height) > 0.03:
        warn(key, f"표정 그림의 비율({edit.width}×{edit.height})이 기본 초상화({base.width}×{base.height})와 다르다 — 윤곽이 어긋날 수 있다")
    if edit.size != base.size:
        edit = edit.resize(base.size, Image.LANCZOS)
    b = np.asarray(base.convert("RGBA"))
    e = np.asarray(edit.convert("RGB"))
    alpha = b[..., 3]
    solid = alpha >= 250
    if solid.any():
        diff = np.abs(b[..., :3].astype(int) - e.astype(int)).sum(-1)[solid].mean()
        if diff > 80:
            # 자세가 바뀐 그림에 기본 윤곽을 씌우면 바뀐 자리에 편집 그림의 바탕이 남는다(흰 얼룩)
            if not has_transparency(edit.convert("RGBA")) and light_border_share(edit) >= 0.6:
                warn(key, f"기본 초상화와 많이 다르다(평균 차이 {diff:.0f}) — 기본 윤곽 대신 이 그림의 밝은 바탕을 직접 지웠다. 가장자리 확인")
                return remove_flat_background(edit)
            warn(key, f"기본 초상화와 많이 다르다(평균 차이 {diff:.0f}) — 자세가 바뀌었는지 확인")
    rgb = np.where(solid[..., None], e, b[..., :3])
    return Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), "RGBA")


def remove_dark_background(img: Image.Image, level: int = 12, gap: int = 15) -> Image.Image:
    """
    새까만 바탕(ChatGPT 가 투명 대신 검게 채운 바탕)을 투명하게. 테두리에 이어진 검은 곳만 지운다.
    옷 틈 · 머리카락 사이의 검은 그림자로 새어 들지 않게, gap 픽셀보다 좁은 길은 끊고 따라간 뒤 그 둘레만 다시 넓힌다.
    """
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    black = rgb.max(-1) <= level

    def from_border(mask: np.ndarray) -> np.ndarray:
        reached = np.zeros_like(mask)
        reached[0, :], reached[-1, :], reached[:, 0], reached[:, -1] = mask[0, :], mask[-1, :], mask[:, 0], mask[:, -1]
        while True:
            grown = reached.copy()
            grown[1:, :] |= reached[:-1, :]
            grown[:-1, :] |= reached[1:, :]
            grown[:, 1:] |= reached[:, :-1]
            grown[:, :-1] |= reached[:, 1:]
            grown &= mask
            if (grown == reached).all():
                return reached
            reached = grown

    def as_l(mask: np.ndarray) -> Image.Image:
        return Image.fromarray((mask * 255).astype(np.uint8), "L")

    core = np.asarray(as_l(black).filter(ImageFilter.MinFilter(gap))) > 0
    seed = from_border(core)
    near = (np.asarray(as_l(seed).filter(ImageFilter.MaxFilter(gap + 2))) > 0) & black
    gone = from_border(near)
    mask = as_l(~gone).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.putalpha(mask)
    return out


def has_transparency(img: Image.Image) -> bool:
    if img.mode != "RGBA":
        return False
    return int(np.asarray(img)[..., 3].min()) < 200


def light_border_share(img: Image.Image) -> float:
    """테두리 픽셀 중 밝은 무채색(흰·밝은 회색 바탕)의 비율"""
    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    mx, mn = border.max(-1), border.min(-1)
    return float(((mn > 170) & ((mx - mn) < 20)).mean())


def remove_flat_background(img: Image.Image, props: bool = False) -> Image.Image:
    """
    밝은 무채색 바탕(체크무늬·밝은 회색)을 투명하게. 이미 투명하면 그대로.
      1) 테두리에서 이어지는 밝은 무채색 중, 테두리에서 가장 흔한 두 색(바탕색)에 가까운 것만 따라 지운다.
         (은빛 · 흰 머리카락처럼 밝은 무채색이라도 바탕색과 다르면 남는다.)
      2) 머리카락 사이처럼 테두리와 끊긴 바탕 조각은, 바탕색과 아주 가깝고 크기가 큰 것만 지운다
         (물체의 작은 하이라이트는 남는다). 소품(props)은 밝은 무채색 덩어리를 모두 바탕으로 본다(나무·쇠라서).
      3) 지운 곳과 맞닿은 밝은 무채색 테만 한 겹 깎는다(가는 나뭇가지 · 어두운 선은 남는다).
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
    dist = np.min([np.abs(rgb - c).sum(-1) for c in top], axis=0)
    near = dist < 20
    # 바탕은 거의 완전한 무채색이다(창백한 피부는 붉은 기가 있어 남는다)
    tight = (near | props) & loose & ((mx - mn) < (12 if props else 8))
    flood = loose & (dist <= 36)

    reached = np.zeros_like(flood)
    reached[0, :] = flood[0, :]
    reached[-1, :] = flood[-1, :]
    reached[:, 0] = flood[:, 0]
    reached[:, -1] = flood[:, -1]
    while True:
        grown = reached.copy()
        grown[1:, :] |= reached[:-1, :]
        grown[:-1, :] |= reached[1:, :]
        grown[:, 1:] |= reached[:, :-1]
        grown[:, :-1] |= reached[:, 1:]
        grown &= flood
        if (grown == reached).all():
            break
        reached = grown
    blobs = Image.fromarray((tight * 255).astype(np.uint8), "L").filter(ImageFilter.MinFilter(5 if props else 9)).filter(ImageFilter.MaxFilter(7 if props else 11))
    pockets = (np.asarray(blobs) > 0) & loose
    gone = reached | pockets
    ring = (np.asarray(Image.fromarray((gone * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(3))) > 0) & ~gone & loose
    alpha = np.where(gone | ring, 0, 255).astype(np.uint8)
    mask = Image.fromarray(alpha, "L").filter(ImageFilter.GaussianBlur(0.8))
    out = Image.fromarray(a, "RGBA")
    out.putalpha(mask)
    return out


def fill_enclosed(img: Image.Image) -> Image.Image:
    """
    바탕을 지운 뒤, 바깥(그림 가장자리)과 이어지지 않은 안쪽 투명 구멍을 다시 메운다.
    메달 아이콘 · 게시판처럼 속이 꽉 찬 그림에서 밝은 하이라이트(해 · 별빛 · 금속 광택)가 바탕으로 지워진 것을 되돌린다.
    """
    a = np.asarray(img.getchannel("A"))
    clear = a < 128
    reached = np.zeros_like(clear)
    reached[0, :] = clear[0, :]
    reached[-1, :] = clear[-1, :]
    reached[:, 0] = clear[:, 0]
    reached[:, -1] = clear[:, -1]
    while True:
        grown = reached.copy()
        grown[1:, :] |= reached[:-1, :]
        grown[:-1, :] |= reached[1:, :]
        grown[:, 1:] |= reached[:, :-1]
        grown[:, :-1] |= reached[:, 1:]
        grown &= clear
        if (grown == reached).all():
            break
        reached = grown
    holes = clear & ~reached
    if not holes.any():
        return img
    # 구멍 둘레의 반투명 테(흐림)까지 함께 메운다
    fill = np.asarray(Image.fromarray((holes * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(5))) > 0
    out = img.copy()
    out.putalpha(Image.fromarray(np.where(fill, 255, a).astype(np.uint8), "L"))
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


def label_parts(mask: np.ndarray) -> np.ndarray:
    """불투명 덩어리마다 번호(덩어리 안 가장 작은 화소 번호). 바탕은 -1. scipy 없이 이웃 최솟값 전파 + 포인터 건너뛰기."""
    h, w = mask.shape
    inf = h * w
    lab = np.where(mask, np.arange(h * w).reshape(h, w), inf)
    while True:
        m = lab.copy()
        m[1:, :] = np.minimum(m[1:, :], lab[:-1, :])
        m[:-1, :] = np.minimum(m[:-1, :], lab[1:, :])
        m[:, 1:] = np.minimum(m[:, 1:], lab[:, :-1])
        m[:, :-1] = np.minimum(m[:, :-1], lab[:, 1:])
        m = np.where(mask, m, inf)
        flat = m.ravel()
        m[mask] = flat[m[mask]]
        if np.array_equal(m, lab):
            return np.where(mask, lab, -1)
        lab = m


def drop_edge_bits(cell: Image.Image, share: float = 0.04, loose: float = 0.0) -> Image.Image:
    """
    칸 가장자리에 닿은 작은 조각(옆 칸 그림의 끄트머리, 칸 그림의 share 보다 작은 덩어리)을 지운다.
    loose > 0 이면 가장자리에 닿지 않아도 그보다 작은 떠 있는 부스러기를 지운다(소품만. 초상화의 나비·잎은 남긴다).
    """
    a = np.asarray(cell.getchannel("A"))
    mask = a > 60
    total = int(mask.sum())
    if not total:
        return cell
    lab = label_parts(mask)
    ids, sizes = np.unique(lab[mask], return_counts=True)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist()) - {-1}
    drop = [i for i, s in zip(ids.tolist(), sizes.tolist()) if (s < total * share and i in border) or s < total * loose]
    if not drop:
        return cell
    erase = np.isin(lab, drop)
    grown = Image.fromarray((erase * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(5))
    alpha = np.where(np.asarray(grown) > 0, 0, a).astype(np.uint8)
    out = cell.copy()
    out.putalpha(Image.fromarray(alpha, "L"))
    return out


def split_sheet(src: Path, spec: dict, name: str) -> list[tuple[str, Image.Image]]:
    """
    묶음 그림을 칸대로 잘라 (키, 그림) 목록으로. as = portrait 이면 초상화 규격(아래 가운데 정렬).
    칸 경계에 그림이 걸쳐 있으면(잘렸을 수 있음) 경고하고, 칸 가장자리의 작은 조각은 지운다. boxes 로 칸 대신 네모를 줄 수 있다.
    화면 그림: opaque = 바탕을 지우지 않고 칸을 inset 만큼 안쪽으로 잘라 size×size(전투판 바닥),
    trim = 그림 둘레에 맞춰 잘라 비율을 지킴(늘려 쓰는 틀), size = 정사각 칸 크기(기본 256),
    solid = 바탕을 지운 뒤 안쪽 구멍을 다시 메움(메달 아이콘처럼 속이 꽉 찬 그림).
    """
    opaque = bool(spec.get("opaque"))
    raw = Image.open(src)
    sheet = raw.convert("RGBA") if opaque else remove_flat_background(raw, props=spec.get("as") != "portrait")
    if spec.get("solid"):
        sheet = fill_enclosed(sheet)
    cols, rows = spec["grid"]
    cw, ch = sheet.width / cols, sheet.height / rows
    boxes: dict = spec.get("boxes", {})
    size = int(spec.get("size", PROP_SIZE))
    a = np.asarray(sheet.getchannel("A"))
    # 꽉 찬 묶음(바닥)은 칸 경계에 그림이 걸쳐 있는 것이 정상이고, 모든 키에 boxes 가 있으면 칸 경계는 쓰지 않는다
    check = not opaque and not all(k in boxes for k in spec["keys"] if k)
    for c in range(1, cols) if check else ():
        x = round(c * cw)
        band = a[:, max(0, x - 1) : x + 2] > 120
        if band.any(1).mean() > 0.06:
            warn(name, f"세로 칸 경계 {c}에 그림이 걸쳐 있다 — 가장자리 작은 조각은 지웠다. 잘린 것이 없는지 확인(필요하면 boxes 로 조정)")
    for r in range(1, rows) if check else ():
        y = round(r * ch)
        band = a[max(0, y - 1) : y + 2, :] > 120
        if band.any(0).mean() > 0.06:
            warn(name, f"가로 칸 경계 {r}에 그림이 걸쳐 있다 — 가장자리 작은 조각은 지웠다. 잘린 것이 없는지 확인(필요하면 boxes 로 조정)")
    out = []
    for i, key in enumerate(spec["keys"]):
        if not key:
            continue
        if key in boxes:
            x0, y0, x1, y1 = boxes[key]
            box = (round(x0 * sheet.width), round(y0 * sheet.height), round(x1 * sheet.width), round(y1 * sheet.height))
        else:
            c, r = i % cols, i // cols
            box = (round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))
        if opaque:
            inset = float(spec.get("inset", 0.03))
            dx, dy = round((box[2] - box[0]) * inset), round((box[3] - box[1]) * inset)
            cell = sheet.crop((box[0] + dx, box[1] + dy, box[2] - dx, box[3] - dy))
            out.append((key, cell.resize((size, size), Image.LANCZOS)))
            continue
        cell = drop_edge_bits(sheet.crop(box), loose=0 if spec.get("as") == "portrait" else 0.01)
        bbox = cell.getchannel("A").getbbox()
        if bbox is None:
            warn(key, "칸이 비어 있다")
            continue
        if spec.get("as") == "portrait":
            out.append((key, fit_center(cell, PORTRAIT_SIZE, anchor_bottom=True, pad=0.0)))
        elif spec.get("trim"):
            out.append((key, cell.crop(bbox)))
        else:
            out.append((key, fit_center(cell, (size, size))))
    return out


def head_crop(img: Image.Image, ratio: float = 0.46, face: list[float] | None = None) -> Image.Image:
    """
    초상화에서 얼굴 부분(위쪽 정사각형). 머리 위의 가는 것(뿔·나비·나뭇가지)에 끌려 올라가지 않게,
    가로로 어느 정도 차는 첫 줄을 머리 꼭대기로 본다. face([x, y, 크기])가 있으면 그대로 쓴다.
    """
    w, h = img.size
    if face:
        fx, fy, fs = face
        side = int(fs * w)
        x0 = max(0, min(w - side, round(fx * w - side / 2)))
        y0 = max(0, min(h - side, round(fy * h - side / 2)))
        return img.crop((x0, y0, x0 + side, y0 + side))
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


def make_token(portrait: Image.Image, dest: Path, face: list[float] | None = None) -> Image.Image:
    """전투판의 둥근 말: 얼굴을 둥글게 잘라 어두운 바탕 위에(투명한 곳이 판에 비치지 않게)."""
    s = TOKEN_SIZE
    face_img = head_crop(portrait, face=face).convert("RGBA").resize((s, s), Image.LANCZOS)
    base = Image.new("RGBA", (s, s), (38, 32, 27, 255))
    base.alpha_composite(face_img)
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


ORDER_ROW = re.compile(r"^\|\s*(\d{2})\s*\|\s*(\d+)\s*\|\s*([A-Z]+\d+)\s*\|\s*([^|]+?)\s*\|\s*`([^`]+)`\s*\|\s*([^|]*?)\s*\|\s*$")
# 진행표는 개발 단계(M0, M2 …)마다 「### M0 …」 제목 아래에 따로 있다(2026-12-13). 제목이 없으면 M0
STAGE_HEAD = re.compile(r"^#{2,4}\s+(M\d+)\b")
# 게임 타이틀의 「그림 n/N」은 시험판(M0) 그림만 센다
TRIAL_STAGE = "M0"
ORDER_BOOKS = (("art", README), ("ui", UI_README))
FOLDER = {"cg": "cg", "bg": "bg", "map": "map", "portrait": "portrait", "symbol": "ui"}
OUT_FOLDERS = ("cg", "bg", "map", "portrait", "prop", "token", "ui", "icon", "tile", "tower")


def strip_ext(name: str) -> str:
    for ext in EXTS:
        if name.lower().endswith(ext):
            return name[: -len(ext)]
    return name


def read_orders() -> tuple[dict[Path, list[str]], list[dict]]:
    """진행표(그림 주문 · 화면 그림 주문의 00_먼저_읽기.md)의 줄: 일차 · 순서 · ID · 그림 · 저장 이름 · 상태."""
    books: dict[Path, list[str]] = {}
    orders = []
    for book, path in ORDER_BOOKS:
        if not path.exists():
            continue
        lines = path.read_text(encoding="utf-8").splitlines()
        books[path] = lines
        stage = TRIAL_STAGE
        for i, line in enumerate(lines):
            h = STAGE_HEAD.match(line)
            if h:
                stage = h[1]
            m = ORDER_ROW.match(line)
            if m:
                orders.append({"book": book, "path": path, "stage": stage, "line": i, "day": m[1], "id": m[3], "title": m[4], "name": strip_ext(m[5]), "status": m[6]})
    return books, orders


def order_status(o: dict, applied: set[str]) -> str:
    if o["name"] not in ART_FILES:
        return "대기"
    if o["name"].startswith("ref."):
        return "완료(참조용)"
    return "적용" if o["name"] in applied else "완료"


def update_orders(books: dict[Path, list[str]], orders: list[dict], applied: set[str]) -> None:
    dirty: set[Path] = set()
    for o in orders:
        status = order_status(o, applied)
        if status != o["status"]:
            books[o["path"]][o["line"]] = re.sub(r"\|\s*[^|]*?\s*\|\s*$", f"| {status} |", books[o["path"]][o["line"]])
            o["status"] = status
            dirty.add(o["path"])
    for path in dirty:
        path.write_text("\n".join(books[path]) + "\n", encoding="utf-8")


def file_sha(p: Path) -> str:
    return hashlib.sha1(p.read_bytes()).hexdigest()[:16]


def check_aspect(key: str, img: Image.Image, kind: str, frame: bool) -> None:
    w, h = img.size
    r = w / h
    if max(w, h) < 900:
        warn(key, f"그림이 작다({w}×{h}) — 태블릿에서 흐리게 보일 수 있다")
    if kind in ("cg", "bg") and not frame and not 1.35 <= r <= 1.85:
        warn(key, f"가로 3:2 가 아니다({w}×{h}) — 5:3 으로 자를 때 많이 잘린다(focus 로 남길 곳을 고를 수 있다)")
    if kind == "portrait" and not 0.55 <= r <= 0.8:
        warn(key, f"세로 2:3 이 아니다({w}×{h}) — 늘이지 않고 비율대로 넣었다")
    if kind == "map" and not 1.4 <= r <= 1.6:
        warn(key, f"가로 3:2 가 아니다({w}×{h}) — 게임의 판 · 길 좌표와 어긋날 수 있다")


def check_cutout(key: str, img: Image.Image) -> None:
    """바탕을 지운 뒤에도 테두리가 거의 불투명하면 어두운 바탕 등으로 못 지운 것이다."""
    a = np.asarray(img.convert("RGBA"))[..., 3]
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    if (border > 128).mean() > 0.5:
        warn(key, "바탕을 지우지 못했다(어두운 바탕이나 무늬 바탕?) — 투명 또는 밝은 단색 바탕으로 다시 요청")


# ───────── 확인용 그림 ─────────

TILE = (480, 330)
BOX = (40, 548, 1240, 744)  # 이야기 화면의 대화창(설계 좌표 1280×768)
PORTRAIT_TOP, PORTRAIT_H = 30, 760


def ui_font(size: int) -> ImageFont.ImageFont:
    for f in ("C:/Windows/Fonts/malgunbd.ttf", "C:/Windows/Fonts/malgun.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def checker(size: tuple[int, int], cell: int = 14) -> Image.Image:
    img = Image.new("RGB", size, (62, 58, 54))
    d = ImageDraw.Draw(img)
    for y in range(0, size[1], cell):
        for x in range((y // cell) % 2 * cell, size[0], cell * 2):
            d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(84, 79, 74))
    return img


def tile_for(key: str, img: Image.Image, note: str, warned: bool) -> Image.Image:
    t = Image.new("RGBA", TILE, (24, 21, 18, 255))
    d = ImageDraw.Draw(t)
    kind = key.split(".")[0]
    small = ui_font(14)
    if kind in ("cg", "bg", "title"):
        k = 480 / 1280
        t.paste(img.convert("RGB").resize((480, 288), Image.LANCZOS), (0, 0))
        d.rectangle(tuple(round(v * k) for v in BOX), fill=None, outline=(214, 170, 96), width=2)
        box = Image.new("RGBA", TILE, (0, 0, 0, 0))
        ImageDraw.Draw(box).rectangle(tuple(round(v * k) for v in BOX), fill=(14, 12, 10, 140))
        t = Image.alpha_composite(t, box)
        d = ImageDraw.Draw(t)
        d.text((24, round(BOX[1] * k) + 6), "대화창이 덮는 곳", font=small, fill=(214, 170, 96))
    elif kind == "portrait":
        ph = 290
        pw = round(ph * img.width / img.height)
        p = img.convert("RGBA").resize((pw, ph), Image.LANCZOS)
        bg = checker((pw, ph)).convert("RGBA")
        bg.alpha_composite(p)
        t.paste(bg, (10, 4))
        y = 4 + round(ph * (BOX[1] - PORTRAIT_TOP) / PORTRAIT_H)
        d.line((10, y, 10 + pw, y), fill=(214, 170, 96), width=2)
        d.text((14 + pw, y - 9), "← 대화창 위끝", font=small, fill=(214, 170, 96))
    elif kind == "token":
        board = (92, 78, 58)
        d.rectangle((10, 10, 240, 240), fill=board)
        t.alpha_composite(img.convert("RGBA").resize((210, 210), Image.LANCZOS), (20, 20))
        d.rectangle((270, 90, 370, 190), fill=board)
        t.alpha_composite(img.convert("RGBA").resize((76, 76), Image.LANCZOS), (282, 102))
        d.text((262, 196), "판 위 크기", font=small, fill=(190, 180, 160))
    else:
        board = (92, 78, 58) if kind == "prop" else (16, 14, 12)
        d.rectangle((10, 10, 290, 290), fill=board)
        t.alpha_composite(img.convert("RGBA").resize((270, 270), Image.LANCZOS), (15, 15))
    d.rectangle((0, 300, TILE[0], TILE[1]), fill=(40, 34, 28))
    d.text((8, 304), key, font=ui_font(16), fill=(240, 220, 180))
    d.text((TILE[0] - 8, 306), note, font=small, fill=(160, 150, 135), anchor="ra")
    if warned:
        d.rectangle((0, 0, TILE[0] - 1, TILE[1] - 1), outline=(232, 110, 90), width=4)
        d.text((TILE[0] - 10, 8), "! 확인", font=ui_font(18), fill=(255, 140, 110), anchor="ra")
    return t.convert("RGB")


def contact_sheets(tiles: list[Image.Image]) -> list[Path]:
    CHECK.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    cols, per = 4, 12
    paths = []
    for n, i in enumerate(range(0, len(tiles), per)):
        page = tiles[i : i + per]
        rows = (len(page) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * (TILE[0] + 8) + 8, rows * (TILE[1] + 8) + 8), (10, 9, 8))
        for j, tile in enumerate(page):
            sheet.paste(tile, (8 + (j % cols) * (TILE[0] + 8), 8 + (j // cols) * (TILE[1] + 8)))
        path = CHECK / f"확인_{stamp}_{n + 1}.jpg"
        sheet.save(path, "JPEG", quality=86)
        paths.append(path)
    return paths


def main() -> int:
    ap = argparse.ArgumentParser(description="게임 그림 만들기 · 그림 받기")
    ap.add_argument("--all", action="store_true", help="확인용 그림에 모든 그림을 넣는다")
    ap.add_argument("-v", "--verbose", action="store_true", help="처리한 키를 모두 적는다")
    args = ap.parse_args()

    global ART_FILES
    ART_FILES = scan_art()
    sources: dict = json.loads((OUT / "sources.json").read_text(encoding="utf-8"))
    books, orders = read_orders()
    order_by_name = {o["name"]: o for o in orders}

    state: dict = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}
    today = datetime.now().strftime("%Y-%m-%d")
    new, changed, cur = [], [], {}
    for stem, p in ART_FILES.items():
        sha = file_sha(p)
        prev = state.get(stem)
        if prev is None:
            new.append(stem)
        elif prev["sha"] != sha:
            changed.append(stem)
        cur[stem] = {"file": p.name, "sha": sha, "since": prev["since"] if prev and prev["sha"] == sha else today}
    removed = sorted(s for s in state if s not in ART_FILES)
    fresh = set(new) | set(changed)

    images: dict[str, dict] = {}
    produced: list[tuple[str, Image.Image, str | None]] = []
    bases: dict[str, tuple[Image.Image, str | None, list[float] | None]] = {}
    applied: set[str] = set()
    missing: list[str] = []
    later: list[str] = []

    def record(key: str, folder: str, out: Image.Image, note: str, stem: str | None) -> None:
        images[key] = {"file": f"{folder}/{key}.webp", "w": out.width, "h": out.height}
        produced.append((key, out, stem))
        if args.verbose or (stem in fresh):
            print(f"  {key:32s} ← {note}")

    for key, spec in sources.items():
        if key.startswith("_"):
            continue
        if spec.get("later"):
            if art_path(spec.get("art", "")):
                later.append(key)
            continue
        kind = spec["kind"]
        stem = spec.get("art") if spec.get("art") and art_path(spec["art"]) else None
        src = art_path(stem) if stem else None
        if src is None and spec.get("novel"):
            p = NOVEL / spec["novel"]
            src = p if p.exists() else None
        if src is None:
            missing.append(key)
            continue
        if kind == "sheet":
            sheet_faces = spec.get("face", {})
            for sub, img in split_sheet(src, spec, key):
                folder = sub.split(".")[0]
                if folder == "portrait":
                    check_cutout(sub, img)
                save_webp(img, OUT / folder / f"{sub}.webp", WEBP_Q[folder])
                record(sub, folder, img, f"{src.name} (묶음)", stem)
                if folder == "portrait" and sub.endswith(".base"):
                    bases[sub] = (img, stem, sheet_faces.get(sub))
            if stem:
                applied.add(stem)
            continue
        folder = FOLDER.get(kind)
        if folder is None:
            missing.append(key)
            continue
        dest = OUT / folder / f"{key}.webp"
        raw = Image.open(src)
        if stem:
            check_aspect(key, raw, kind, bool(spec.get("frame")))
        if kind in ("cg", "bg"):
            out = make_scene(src, dest, WEBP_Q[kind], frame=bool(spec.get("frame")), focus=spec.get("focus"))
        elif kind == "map":
            # cutout = 둘레의 밝은 단색 바탕을 지운다(게시판처럼 판 모양이 네모가 아닌 그림)
            out = fill_enclosed(remove_flat_background(raw)) if spec.get("cutout") else raw.convert("RGB")
            if out.width > MAP_MAX_W:
                out = out.resize((MAP_MAX_W, round(out.height * MAP_MAX_W / out.width)), Image.LANCZOS)
            save_webp(out, dest, WEBP_Q["map"])
        elif kind == "portrait":
            img = raw
            if spec.get("darkBg") and not has_transparency(raw.convert("RGBA")):
                img = remove_dark_background(raw)
                check_cutout(key, img)
            elif spec.get("alphaFrom"):
                base = art_path(spec["alphaFrom"])
                if base is None:
                    warn(key, f"기본 초상화({spec['alphaFrom']})가 아직 없어서 쓰지 못했다")
                    missing.append(key)
                    continue
                base_img = Image.open(base)
                # 기본 초상화가 단색 바탕이면 그 바탕을 먼저 지워야 윤곽을 빌릴 수 있다
                if not has_transparency(base_img.convert("RGBA")):
                    base_img = remove_flat_background(base_img)
                img = apply_base_alpha(img, base_img, key)
            elif not has_transparency(img.convert("RGBA")):
                warn(key, "배경이 투명하지 않아 밝은 단색 바탕을 지웠다 — 머리카락·가장자리가 깨끗한지 확인")
                img = remove_flat_background(img)
                check_cutout(key, img)
            out = fit_portrait(img.convert("RGBA"))
            save_webp(out, dest, WEBP_Q["portrait"])
            if key.endswith(".base"):
                bases[key] = (out, stem, spec.get("face"))
        else:  # symbol
            img = remove_flat_background(raw, props=True)
            check_cutout(key, img)
            out = fit_center(img, (SYMBOL_SIZE, SYMBOL_SIZE))
            save_webp(out, dest, WEBP_Q["ui"])
        if stem:
            applied.add(stem)
        record(key, folder, out, src.name, stem)

    for key, (img, stem, face) in sorted(bases.items()):
        who = key.split(".")[1]
        tkey = f"token.{who}"
        out = make_token(img, OUT / "token" / f"{tkey}.webp", face)
        record(tkey, "token", out, f"{key} (얼굴)", stem)

    # 원본이 없어진 키의 옛 그림은 지운다(게임이 다시 임시 그림을 쓰게)
    keep = {e["file"] for e in images.values()}
    stale = []
    for folder in OUT_FOLDERS:
        for f in sorted((OUT / folder).glob("*.webp")) if (OUT / folder).exists() else []:
            if f"{folder}/{f.name}" not in keep:
                f.unlink()
                stale.append(f"{folder}/{f.name}")

    art_orders = [o for o in orders if o["book"] == "art"]
    trial_orders = [o for o in art_orders if o["stage"] == TRIAL_STAGE]
    received = sum(1 for o in art_orders if o["name"] in ART_FILES)
    trial_received = sum(1 for o in trial_orders if o["name"] in ART_FILES)
    manifest = {"art": {"received": trial_received, "total": len(trial_orders)}, "images": dict(sorted(images.items()))}
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    base = art_path("portrait.chail.base")
    if base:
        make_icons(base)

    update_orders(books, orders, applied)
    STATE.write_text(json.dumps(dict(sorted(cur.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # ───────── 보고 ─────────
    def label(stem: str) -> str:
        o = order_by_name.get(stem)
        return f"({o['stage']} {o['day']}일차 {o['id']} {o['title']})" if o else ""

    print("\n── 그림 받기 ──")
    print(f"새로 들어온 그림 {len(new)}장" + ("" if new else " (없음)"))
    for s in new:
        print(f"  + {s:34s} {label(s)}")
    if changed:
        print(f"바뀐 그림 {len(changed)}장")
        for s in changed:
            print(f"  ~ {s:34s} {label(s)}")
    if removed:
        print("완성\\ 에서 없어진 그림: " + ", ".join(removed))
    known = {o["name"] for o in orders} | {v["art"] for k, v in sources.items() if not k.startswith("_") and v.get("art")}
    unknown = sorted(s for s in ART_FILES if s not in known)
    if unknown:
        print("이름을 확인할 파일 (게임이 읽지 않음)")
        for s in unknown:
            guess = difflib.get_close_matches(s, sorted(known), n=1, cutoff=0.5)
            hint = f" → 혹시 「{guess[0]}{ART_FILES[s].suffix}」?" if guess else ""
            print(f"  ? {ART_FILES[s].name}{hint}")
    if WARNINGS:
        print("\n── 확인할 것 ──")
        for w in WARNINGS:
            print(f"  ! {w}")
    if stale:
        print("\n원본이 없어 지운 게임 그림: " + ", ".join(stale))

    waiting = [o for o in orders if o["name"] not in ART_FILES]
    print("\n── 진행 ──")
    n_ref = sum(1 for o in art_orders if o["status"] == "완료(참조용)")
    n_applied = sum(1 for o in art_orders if o["status"] == "적용")
    print(f"받은 그림 {received}/{len(art_orders)} (게임에 적용 {n_applied} · 참조용 {n_ref}) · 게임 그림 키 {len(images)}개 · 아직 임시 그림 {len(missing)}개")
    stages = sorted({o["stage"] for o in art_orders})
    if len(stages) > 1:
        print("단계별: " + " · ".join(f"{s} {sum(1 for o in art_orders if o['stage'] == s and o['name'] in ART_FILES)}/{sum(1 for o in art_orders if o['stage'] == s)}" for s in stages))
    ui_orders = [o for o in orders if o["book"] == "ui"]
    if ui_orders:
        ui_got = sum(1 for o in ui_orders if o["name"] in ART_FILES)
        ui_applied = sum(1 for o in ui_orders if o["status"] == "적용")
        print(f"화면 그림 {ui_got}/{len(ui_orders)} (게임에 적용 {ui_applied})")
    for book, title in (("art", "남은 주문"), ("ui", "남은 화면 그림")):
        days: dict[tuple[str, str], list[str]] = {}
        for o in waiting:
            if o["book"] == book:
                days.setdefault((o["stage"], o["day"]), []).append(o["id"])
        if days:
            print(f"{title}: " + " · ".join(f"{s} {d}일차 {len(ids)}장" for (s, d), ids in sorted(days.items())))
    if later:
        print("처리 방식이 아직 없는 그림: " + ", ".join(later))

    warned_keys = {w.split(":", 1)[0] for w in WARNINGS}
    pick = [(k, img, stem) for k, img, stem in produced if args.all or (stem in fresh)]
    if pick:
        tiles = [tile_for(k, img, ART_FILES[stem].name if stem else "원작 삽화", k in warned_keys) for k, img, stem in pick]
        for p in contact_sheets(tiles):
            print(f"확인용 그림: {p.relative_to(GAME)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
