# Graysons Qoiner and FrostGTA

Open index.html locally in a modern browser with gzip streams, or run
`docker compose up --build` in this folder and visit http://127.0.0.1:8787/
and http://127.0.0.1:8787/research/. Building needs the Python base image.
Stop with `docker compose down`. No volume, account or node is required.
Use `python3 verify.py` with Node 22 for a synthetic smoke test.

Select a Victory ZIP or all three loose files (0, 1, manifest). Export GG01,
reopen it and recover the originals. Allow multiple downloads for the triple.
Compare recovered bytes before relying on backups. Never publish save files.
The archive reader inspects ZIP names only. It does not parse money, vehicles
or progress, rebuild encrypted data, sign saves or install an in-game station.

Start and stop a local session. Save the report, then in the matching
[Frozen AI branch](https://github.com/FrosTether/frozen-ai/pull/3) run
`python3 -m frozen_ai.streamer /path/to/session.json`. Add `--coach` for
local inference at 127.0.0.1:8080. No gameplay, wallet or portrait is sent.
This is a standalone preview. No public deployment or chain activation.

SPDX-License-Identifier: GPL-3.0-only

The original code in this directory is licensed under the GNU General Public
License version 3 only, without warranty. See LICENSE.
