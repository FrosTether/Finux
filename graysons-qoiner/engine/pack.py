"""Packs the parts of Save Garage's engine that Qoiner uses, with Qoiner's own additions, into one archive.

usage: python3 -I pack.py <save-garage checkout> <archive>. The archive is the source code: nothing in it is compiled.
modules.txt lists Save Garage's modules, unchanged. test/engine_test.py runs on the archive, so one that is missing shows.
"""
import pathlib
import sys
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
garage, out = pathlib.Path(sys.argv[1]), sys.argv[2]
members = {n + '.py': (garage / 'engine' / (n + '.py')).read_bytes() for n in (HERE / 'modules.txt').read_text().split()}
for path in sorted(HERE.rglob('*.py')):
    if path.name != 'pack.py':
        members[path.relative_to(HERE).as_posix()] = path.read_bytes()
members['bodysliders.json'] = (garage / 'engine' / 'bodysliders.json').read_bytes()
for name in ('LICENSE', 'NOTICE', 'CREDITS.md'):
    members[name] = (garage / name).read_bytes()
with zipfile.ZipFile(out, 'w') as z:
    for name in sorted(members):        # fixed order and dates, so the same input gives the same bytes
        z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), members[name], zipfile.ZIP_DEFLATED, 9)
print(len(members), 'files,', pathlib.Path(out).stat().st_size, 'bytes')
