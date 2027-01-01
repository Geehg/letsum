"""Publish the local Search Console follow-up ledger to the private admin report."""
import argparse
import html
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PREFIX = 'https://letsum.app/'
DETAIL = re.compile(r'font/[a-z0-9-]+\.html|(?:logos|mascots)/brands/[a-z0-9-]+/')
FIELDS = ('first_seen', 'last_index_check', 'index_status', 'live_status', 'accepted_at', 'hold_reason')


def statements(ledger):
    for url, record in ledger.items():
        path = url.removeprefix(PREFIX)
        if not url.startswith(PREFIX) or not DETAIL.fullmatch(path):
            raise ValueError(f'상세 페이지 주소 확인 필요: {url}')
        source = ROOT / 'html' / path
        if path.endswith('/'):
            source /= 'index.html'
        title = re.search(r'<title>(.*?)</title>', source.read_text(), re.S) if source.exists() else None
        row = {key: record.get(key) for key in FIELDS}
        row.update(url=url, name=html.unescape(title[1].split(' — ')[0]) if title else path)
        value = json.dumps(row, ensure_ascii=False).replace("'", "''")
        yield (f"INSERT INTO settings(key,data,updated) VALUES('gsc-detail:{path}','{value}',unixepoch()) "
               "ON CONFLICT(key) DO UPDATE SET data=excluded.data,updated=excluded.updated WHERE settings.data<>excluded.data;")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ledger', type=Path)
    args = parser.parse_args()
    sql = list(statements(json.loads(args.ledger.read_text())))
    if sql:
        with tempfile.NamedTemporaryFile(mode='w', suffix='.sql') as f:
            f.write('\n'.join(sql))
            f.flush()
            subprocess.run(['node_modules/.bin/wrangler','d1','execute','letsum','--remote','--yes','--file',f.name],
                           cwd=ROOT/'worker', check=True)
    print(f'관리자 색인 현황 동기화 {len(sql)}건')
