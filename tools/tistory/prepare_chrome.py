"""Chrome 게시용 로컬 묶음 생성. 기존 게시 기록과 upload, out은 변경하지 않는다."""
import argparse
import base64
import html
import json
import re
import runpy
import shutil
import tempfile
from pathlib import Path
from urllib.parse import unquote, urlsplit


HERE = Path(__file__).resolve().parent
# 2026년 일괄 발행을 시작하기 전의 같은 주제 글도 제외한다.
EARLIER = set("""
국민연금 국민연금공단 GS GS칼텍스 KT 유니스트 UNIST 울산과학기술원 한국건강가정진흥원
우리은행 메리츠 메리츠증권 CJ CJ그룹 하나금융 하나금융그룹 하나금융지주 신한 신한은행
신한금융 신한금융그룹 신한금융지주 한화 한화그룹 NH농협 NH농협은행 농협은행 농협중앙회
KB국민 KB국민은행 국민은행 KB금융 KB금융그룹 포스코 POSCO 기아 기아자동차 SK SK그룹
LG LG그룹 HD현대 현대 현대자동차 한국산업은행 한국전력공사 삼성전자 네이버
""".casefold().split())
# 다른 기관의 파일, 기념 로고만 있는 항목, 구 로고 또는 흰색뿐인 썸네일 등은 검토 후 해제.
REVIEW = set("""
kr-q50363 kr-q489325 kr-q482712 kr-q482716 kr-q50376 kr-q625945 kr-q484160
kr-q482651 kr-q623817 kr-q8034064 kr-q16097602 kr-q50358 kr-q50439
kr-q16094640 kr-q12623085 kr-q16192220 kr-q15623329 kr-q12623717
kr-q12582831 kr-q12601207 kr-q11284963
""".split())
SESSION = re.compile(r";jsessionid=[^?&#;\s\"']+", re.I)
UNSAFE = re.compile(r"sessionid|[?&](?:token|access_token|auth|keyid|signature|sid)=|[\x00-\x1f]", re.I)


def clean_url(value):
    if not value:
        return ""
    url = SESSION.sub("", value).replace(".kr:/", ".kr/").strip().rstrip("&")
    parts = urlsplit(url)
    if (parts.scheme not in ("http", "https") or not parts.hostname or parts.username
            or parts.password or UNSAFE.search(unquote(url))
            or parts.hostname.endswith(("wikipedia.org", "wikidata.org", "namu.wiki"))):
        return ""
    return url


def org_key(name):
    return re.sub(r"[\W_]", "", name.casefold().replace("(주)", ""))


def candidates(b, records, downloads, exclude):
    posted = json.loads((HERE / "posted.json").read_text())["posted"]
    skip = {p["id"] for p in posted} | exclude | REVIEW
    names = {org_key(p["org"]) for p in posted} | EARLIER
    popularity = b["load"]("popularity.json", "records")
    groups = {}
    for r in records:
        groups.setdefault(r["organization_id"], []).append(r)
    def score(r):
        return (popularity.get(r["id"]) or {}).get("score", 0)

    for group in groups.values():
        group.sort(key=lambda r: (-score(r), -len(downloads.get(r["id"], []))))
    for group in sorted(groups.values(), key=lambda g: -score(g[0])):
        if any(r["id"] in skip or org_key(r["organization_name"]) in names for r in group):
            continue
        yield group
        names.add(org_key(group[0]["organization_name"]))


def make_item(b, group, ctx, dest, index):
    first = group[0]
    key, name = first["id"], first["organization_name"]
    thumb = ctx["thumbs"].get(key)
    if not thumb or not thumb.get("file") or not re.fullmatch(r"[\w-]+", key):
        return
    # 로컬에서 변환이 필요 없는 파일만 사용해 Quick Look 실패나 빈 미리보기를 방지한다.
    root = (b["HTML_ROOT"] / "logos" / "thumbs").resolve()
    path = (b["HTML_ROOT"] / thumb["file"].lstrip("/")).resolve()
    if root not in path.parents or path.suffix.lower() not in (".png", ".jpg", ".jpeg", ".gif"):
        return
    if thumb.get("page_url"):
        thumb["page_url"] = clean_url(thumb["page_url"])
        if not thumb["page_url"]:
            return
    files = []
    for rec in group:
        for field in ("source_url", "guideline_url"):
            rec[field] = clean_url(rec.get(field))
        if not rec["source_url"]:
            return
        for file in ctx["downloads"].get(rec["id"], []):
            file["url"] = clean_url(file.get("url"))
            if not file["url"] or re.search(r"\?\?|�|\.xlsx?$|apt_management", file.get("filename") or "", re.I):
                return
            files.append(file)
    p = b["post"]({"name": name}, group, ctx, index)
    if not p["image"]:
        return
    src = b["OUT"] / p["image"]
    with src.open("rb") as source:
        if not source.read(8).startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8", b"GIF8")):
            return
    intro = f"{html.escape(name)}의 로고를 확인할 수 있는 공식 누리집을 안내합니다."
    if files:
        formats = "·".join(dict.fromkeys(f["format"] for f in files))
        intro = f"{html.escape(name)}의 {html.escape(formats)} 자료 {len(files)}건을 안내합니다. 아래 파일명을 누르면 공식 배포처로 연결됩니다."
    rows = b["color_rows"](ctx["colors"].get(key, {}))
    if rows:
        colors = [hx or extra for hx, _, extra, _ in rows if hx or extra][:2]
        if colors:
            label = "공식 색상" if rows[0][3] == "공식 표기" else "이미지에서 추출한 참고 색상"
            intro += f" {label}은 {html.escape(', '.join(colors))}입니다."
    body = re.sub(r"^<p>.*?</p>", lambda _: f"<p>{intro}</p>", p["body"], count=1)
    body = re.sub(r"<!--.*?-->\s*", "", body, flags=re.S)
    body = re.sub(r"<p>\[대표 이미지: [^\]]*\]</p>", "<p>@@IMAGE@@</p>", body)
    body = body.replace("공식 CI 안내 페이지", "공식 누리집").replace(">RGB </td>", "></td>")
    # 티스토리의 기본 편집기는 붙여넣은 th 텍스트를 표 밖으로 이동시킨다.
    body = re.sub(r"<th[^>]*>(.*?)</th>", r"<td><strong>\1</strong></td>", body)
    body = re.sub(r'<span style="[^"]*background:"></span>', "", body)
    if body.count("<p>@@IMAGE@@</p>") != 1 or UNSAFE.search(unquote(html.unescape(body)).replace("\n", "")):
        return
    image = key + src.suffix
    shutil.copyfile(src, dest / image)
    return dict(id=key, org=name, title=p["title"], body=body, tags=p["tag_list"], image=image)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=30)
    parser.add_argument("--dest", type=Path, required=True)
    parser.add_argument("--exclude", default="", help="추가로 제외할 기록 ID를 쉼표로 구분")
    args = parser.parse_args()
    dest = args.dest.resolve()
    if args.count < 1 or Path("/private/tmp") not in dest.parents:
        parser.error("양수 건수와 /private/tmp 하위의 새 폴더를 지정하세요.")
    dest.mkdir(parents=True, exist_ok=True, mode=0o700)
    if any(dest.iterdir()):
        parser.error("기존 파일이 있는 폴더는 사용할 수 없습니다.")
    b = runpy.run_path(str(HERE / "build_drafts.py"))["post"].__globals__
    records = b["load"]("catalog.json", "records")
    ctx = {k: b["load"](v + ".json", v) for k, v in (
        ("colors", "colors"), ("downloads", "downloads"), ("thumbs", "thumbnails"))}
    exclude = {s.strip() for s in args.exclude.split(",") if s.strip()}
    posts = []
    with tempfile.TemporaryDirectory(dir="/private/tmp") as scratch:
        b["OUT"] = Path(scratch)
        ctx["img_dir"] = b["OUT"] / "img"
        ctx["img_dir"].mkdir()
        for group in candidates(b, records, ctx["downloads"], exclude):
            item = make_item(b, group, ctx, dest, len(posts) + 1)
            if item:
                posts.append(item)
                print(len(posts), item["id"], item["org"])
                if len(posts) >= args.count:
                    break
    (dest / "posts.json").write_text(json.dumps(posts, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    cards = ['<meta charset="utf-8"><title>로고 원본 검토</title>',
             '<style>body{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}'
             'figure{text-align:center;margin:12px}img{width:100%;height:85px;object-fit:contain}</style>']
    for p in posts:
        image = dest / p["image"]
        kind = {".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".gif": "gif"}[image.suffix]
        data = base64.b64encode(image.read_bytes()).decode("ascii")
        org = html.escape(p["org"])
        cards.append(f'<figure><img src="data:image/{kind};base64,{data}" alt="{org}">'
                     f'<figcaption>{org}</figcaption></figure>')
    (dest / "logos.html").write_text("\n".join(cards), encoding="utf-8")
    print(f"{len(posts)}건 준비 완료 → {dest}")


if __name__ == "__main__":
    main()
