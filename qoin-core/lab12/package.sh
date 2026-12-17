#!/bin/bash
set -eu
T=${TOOLS:-../android-tools}
bash qoin-core/lab12/test.sh
d=out/pkg
p=$d/usr/share/finux-lab
mkdir -p "$p" "$d/usr/bin" "$d/DEBIAN" "$d/usr/share/applications"
cp "$T/bcprov-jdk18on-1.80.jar" "$p/bcprov.jar"
cp qoin-core/BC-LICENSE.txt "$p/"
head -29 qoin-core/upstream/src/cryptonote_basic/difficulty.cpp >"$p/UPSTREAM.txt"
python3 - "$p" <<'PY'
import zipfile,sys,pathlib
root=pathlib.Path("out/classes")
with zipfile.ZipFile(sys.argv[1]+'/Frostoise.jar','w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('META-INF/MANIFEST.MF','Manifest-Version: 1.0\r\nMain-Class: me.qoin.pq.Desktop\r\nClass-Path: bcprov.jar\r\n\r\n')
 for f in root.rglob('*.class'):
  if not f.name.endswith(('Test.class','Trial.class','ClientProbe.class','ChannelProbe.class','NodeClient.class')) and not f.name.startswith('NodeClient$'):z.write(f,str(f.relative_to(root)))
PY
cat >"$d/usr/bin/frostoise-lab" <<'SH'
#!/bin/sh
umask 077
exec java -jar /usr/share/finux-lab/Frostoise.jar "$@"
SH
chmod 755 "$d/usr/bin/frostoise-lab"
cat >"$d/usr/share/applications/frostoise-lab.desktop" <<'APP'
[Desktop Entry]
Type=Application
Name=Frostoise LAB12
Exec=frostoise-lab
Icon=audio-x-generic
Categories=AudioVideo;
Terminal=false
APP
cat >"$d/DEBIAN/control" <<'DEB'
Package: frostoise-lab
Version: 0.12.0
Architecture: all
Maintainer: Finux LAB12 <lab@example.invalid>
Depends: java17-runtime | java21-runtime | java25-runtime
Description: Frostoise LAB12 desktop verifier and headless test node
 Local tests only. No service is started at installation.
DEB
dpkg-deb --root-owner-group --build "$d" Frostoise-LAB12.deb
java -jar "$p/Frostoise.jar" selftest
mkdir -p out/windows; cp "$p/"* out/windows/
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -o out/windows/Frostoise.exe qoin-core/frostnoise/launcher.go
(cd out/windows;zip -q ../../Frostoise-Windows-LAB12.zip *)
