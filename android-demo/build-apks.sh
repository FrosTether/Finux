#!/usr/bin/env bash
set -euxo pipefail
SDK="${ANDROID_HOME:?}"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
mkdir -p out
keytool -genkeypair -keystore /tmp/finux-debug.jks -storepass android -keypass android -alias androiddebugkey -dname 'CN=Finux Debug' -keyalg RSA -keysize 2048 -validity 3650
for app in FrostWeaver Qoin.me; do
 if [[ "$app" == FrostWeaver ]]; then pkg=tech.finux.frostweaver; url=https://see.finux.tech; else pkg=tech.finux.qoinme; url=https://fotr.finux.tech; fi
 mkdir -p "/tmp/$pkg/classes" "/tmp/$pkg/dex"
 cd "/tmp/$pkg"
 cat > AndroidManifest.xml <<EOF
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$pkg"><uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/><uses-permission android:name="android.permission.INTERNET"/><application android:label="$app" android:theme="@android:style/Theme.Material.NoActionBar" android:allowBackup="false"><activity android:name=".Main" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>
EOF
 cat > Main.java <<EOF
package $pkg;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
public class Main extends Activity {
 public void onCreate(Bundle b){super.onCreate(b);WebView w=new WebView(this);w.getSettings().setJavaScriptEnabled(true);w.getSettings().setDomStorageEnabled(true);w.getSettings().setAllowFileAccess(false);w.getSettings().setAllowContentAccess(false);w.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.getUrl().toString().startsWith("$url/");}});setContentView(w);w.loadUrl("$url/");}
}
EOF
 javac -source 8 -target 8 -cp "$JAR" -d classes Main.java
 "$BT/d8" --lib "$JAR" --output dex $(find classes -name '*.class')
 "$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o unsigned.apk
 zip -j unsigned.apk dex/classes.dex
 "$BT/zipalign" -f 4 unsigned.apk aligned.apk
 "$BT/apksigner" sign --ks /tmp/finux-debug.jks --ks-pass pass:android --key-pass pass:android --out "$GITHUB_WORKSPACE/out/$app.apk" aligned.apk
 "$BT/apksigner" verify "$GITHUB_WORKSPACE/out/$app.apk"
 cd "$GITHUB_WORKSPACE"
done
