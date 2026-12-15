"""Refresh checked-in caption metrics offline. Needs uharfbuzz, fonttools and Brotli.
Run from the project root after refreshing the OG cache. Optional --previews
supplies a directory of local <id>-<weight>.woff2 originals. No fonts are copied.
"""
from pathlib import Path
import argparse
import io
import json
import subprocess
import sys

import uharfbuzz as hb
from fontTools.ttLib import TTFont

TOOLS = Path(__file__).resolve().parent
OUT = TOOLS / 'state' / 'font_measures.json'


def measure(source, phrase, size, weight):
    if source.suffix == '.woff2':
        blob = io.BytesIO()
        with TTFont(str(source)) as tt:
            tt.flavor = None
            tt.save(blob)
        face = hb.Face(blob.getvalue())
    else:
        face = hb.Face(hb.Blob.from_file_path(str(source)))
    font = hb.Font(face)
    font.scale = (face.upem, face.upem)
    font.set_variations({'wght': weight})
    buf = hb.Buffer()
    buf.add_str(phrase)
    buf.guess_segment_properties()
    hb.shape(font, buf)
    glyphs = buf.glyph_infos
    if not glyphs or any(g.codepoint == 0 for g in glyphs):
        return
    width = sum(p.x_advance for p in buf.glyph_positions)
    edges = []
    for g, p in zip(glyphs, buf.glyph_positions):
        ext = font.get_glyph_extents(g.codepoint)
        if ext and ext.height:
            top = ext.y_bearing + p.y_offset
            edges += [top, top + ext.height]
    if width > 0 and edges:
        ratio = size / face.upem
        return [round(width * ratio, 1), round((max(edges) - min(edges)) * ratio, 1)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=TOOLS.parent)
    parser.add_argument('--previews', type=Path)
    opts = parser.parse_args()
    cache = opts.repo / 'tools' / 'state' / 'og_fonts'
    plans = json.loads(subprocess.check_output(['node', TOOLS / 'font_editorial.cjs', opts.repo]))
    known = json.loads(OUT.read_text()) if OUT.is_file() else {}
    stats = {}
    for job in plans:
        key = job['id']
        for weight, digest in job['weights']:
            name = f'{key}-{weight}'
            source = cache / (name + '.ttf')
            if not source.is_file() and opts.previews:
                source = opts.previews / (name + '.woff2')
            if source.is_file():
                try:
                    value = measure(source, job['phrase'], job['size'], weight)
                except Exception as exc:
                    print(key, exc, file=sys.stderr)
                    continue
                if value:
                    stats[key] = [digest, weight, *value]
                    break
            elif key in known and known[key][:2] == [digest, weight]:
                stats[key] = known[key]
                break
    if not stats:
        raise SystemExit('No matching originals or metrics')
    OUT.parent.mkdir(exist_ok=True)
    output = ',\n'.join(json.dumps(k) + ':' + json.dumps(stats[k]) for k in sorted(stats))
    OUT.write_text('{\n' + output + '\n}\n')
    print(f'Registered {len(stats)} of {len(plans)} measurements')


if __name__ == '__main__':
    main()
