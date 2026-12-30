"""검증한 티스토리 공개 목록을 기존 기관별 게시 기록에 추가한다."""
import argparse
import datetime
import json
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit, quote

HERE = Path(__file__).resolve().parent
POSTED = HERE / 'posted.json'


def reconcile(data, rows, catalog):
    items = data['posted']
    existing = {r['id']: r for r in items}
    used = {catalog[r['id']]['organization_id'] for r in items if r['id'] in catalog}
    urls = {unquote(r['url']) for r in items}
    additions = []
    for row in rows:
        rid, title, day, href = (row[k].strip() for k in ('id','title','date','url'))
        dt = datetime.date.fromisoformat(day)
        if dt.isoformat() != day or dt > datetime.date.today():
            raise ValueError(f'발행일 확인 필요 {day}')
        rec = catalog[rid]
        org = rec['organization_name']
        # 운영자가 직접 올린 글에는 약어가 없거나 교표·심볼마크가 함께 표기되기도 한다.
        suffix = (
            r'(?:\([^()]+\))? (?:'
            r'(?:(?:CI|BI|HI|MI|UI|SI|교표·UI|심볼·UI|심볼마크·UI) )?로고'
            r'|(?:UI )?심볼마크·로고|UI 심볼마크|교표|심벌|심벌마크|심볼마크|메인심볼'
            r'|심벌마크·로고|엠블럼·심벌마크|심볼마크·엠블럼|심볼로고·UI|심볼·로고) 소개(?= |$)'
        )
        if not re.match(re.escape(org) + suffix, title):
            raise ValueError(f'기관과 제목 확인 필요 {org} {title}')
        link = urlsplit(href)
        if link.scheme != 'https' or link.netloc != 'leicax.tistory.com' or not re.fullmatch(r'/entry/[^/]+|/\d+',link.path) or link.query or link.fragment:
            raise ValueError(f'글 주소 확인 필요 {href}')
        url = 'https://leicax.tistory.com' + quote(unquote(link.path),safe='/')
        item = dict(id=rid,org=org,title=title,date=day,url=url)
        if rid in existing:
            if all(existing[rid].get(k) == v for k,v in item.items()):
                continue
            raise ValueError(f'이미 기록된 기관의 게시 정보가 다름 {org}')
        if rec['organization_id'] in used or unquote(url) in urls:
            raise ValueError(f'중복 기관 또는 주소 {org}')
        used.add(rec['organization_id'])
        urls.add(unquote(url))
        existing[rid] = item
        additions.append(item)
    items.extend(additions)
    return additions


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('public_json',type=Path,help='관리자 공개 필터에서 확인한 id, title, date, url 객체 배열')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    rows = json.loads(args.public_json.read_text())
    records = json.loads((HERE.parent/'logo-app/data/catalog.json').read_text())['records']
    before = POSTED.read_text()
    data = json.loads(before)
    additions = reconcile(data, rows, {r['id']:r for r in records})
    print('추가 대상',len(additions),'건',', '.join(r['org'] for r in additions))
    if args.write and additions:
        if not (HERE.parent/'state/LOCK').exists() or before != POSTED.read_text():
            raise SystemExit('작업 잠금과 기존 기록을 다시 확인하세요.')
        out = POSTED.with_suffix('.json.new')
        with out.open('x',encoding='utf-8') as f:
            f.write(json.dumps(data,ensure_ascii=False,indent=1)+'\n')
        out.replace(POSTED)
        print('기록 완료',len(data['posted']))


if __name__ == '__main__':
    main()
