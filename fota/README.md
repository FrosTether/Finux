# FOTA — Frozen Over-The-Air updates

Signed, rollback-safe updates for Finux devices. The protocol is in
[PROTOCOL.md](PROTOCOL.md); the software is one file, [`fota.py`](fota.py).
It needs Python 3.12+ and `cryptography` 50 or newer (for ML-DSA-87).

```
pip install -r fota/requirements.txt
```

## On your build machine

Make your keys once. Keep `fota-signing.key` offline; copy `trust.json` to
every device.

```
python3 fota/fota.py keygen --out ~/fota-keys
```

Sign a release (the sequence goes up by itself):

```
python3 fota/fota.py release frostbox-1.4.0.tar.gz --key ~/fota-keys/fota-signing.key --product frostbox --version 1.4.0 --out dist
```

Upload everything in `dist/` to any static host, or serve it on your LAN:

```
python3 fota/fota.py serve dist --port 8080
```

## On a device

Put the trust file in place once:

```
sudo install -D -m 644 trust.json /var/lib/fota/frostbox/trust.json
```

Install the newest release, with a health check that must pass:

```
sudo python3 fota.py apply --root /var/lib/fota/frostbox --product frostbox --manifest https://example.com/frostbox/manifest.json --health '$FOTA_SLOT/healthcheck.sh'
```

Your app then runs from `/var/lib/fota/frostbox/current`. Other commands:
`check`, `status`, `rollback`. The `systemd/` folder has a timer that runs
`apply` every 15 minutes.

## Tests

```
python3 -m unittest discover -s fota/tests
```
