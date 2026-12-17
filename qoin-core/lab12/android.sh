#!/bin/bash
set -eu
T=${TOOLS:-../android-tools}
B=$T/android-15
J=$T/sdk/android.jar
P=pq07-android/app/src/main/java
mkdir -p out
python3 - "$T" <<'PY'
import zipfile,sys
with zipfile.ZipFile(sys.argv[1]+'/bcprov-jdk18on-1.80.jar') as f,zipfile.ZipFile('out/bc.jar','w') as w:
 for p in f.namelist():
  if p.endswith('.class') and p.startswith('org/'):w.writestr(p,f.read(p))
PY
cp "$J" out/platform.jar; zip -qd out/platform.jar "java/*" "javax/*" "org/xml/*" "org/w3c/*" "org/ietf/*"
for mod in app waver; do
 d=out/$mod
 mkdir -p $d/{classes,dex}
 m=pq07-android/$mod/src/main
 if [ "$mod" = app ];then
  id=me.qoin.my.lab12; title=My-Qoin; sources=$(find $P -name '*.java')
 else
  id=me.qoin.frostoise.lab12;title=Frostoise;sources=$(find "$P" "$m/java" -name '*.java' ! -name MainActivity.java)
 fi
 java -jar "$T/ecj-3.37.0.jar" -17 -warn:none -proc:none -classpath "out/platform.jar:out/bc.jar" -d "$d/classes" $sources
 sed "s/<manifest /<manifest package=\"$id\" /;s/\.WaverActivity/me.qoin.waver.WaverActivity/;s/label=\"[^\"]*\"/label=\"$title LAB12\"/" "$m/AndroidManifest.xml" >$d/AndroidManifest.xml
 "$B/aapt2" link -I "$J" --manifest "$d/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 --version-code 12 --version-name 0.12-lab -o $d/base.apk
 java -Xmx3g -cp "$B/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$J" --output "$d/dex" out/bc.jar $(find "$d/classes" -name '*.class')
 zip -qj "$d/base.apk" "$d"/dex/*.dex
 "$B/zipalign" -f 4 "$d/base.apk" "$d/aligned.apk"
 apk="$title-LAB12.apk"
 "$B/apksigner" sign --ks "${KEYSTORE:-$T/finux-dev.p12}" --ks-pass file:"${PASSFILE:-$T/pass}" --ks-key-alias finux --out "$apk" "$d/aligned.apk"
 "$B/apksigner" verify --verbose --print-certs "$apk"
 "$B/aapt2" dump badging "$apk" | head -1
done
