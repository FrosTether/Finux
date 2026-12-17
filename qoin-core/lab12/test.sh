#!/bin/bash
set -eu
T=${TOOLS:-../android-tools}
P=pq07-android/app/src/main/java/me/qoin/pq
mkdir -p out/classes
cp="$T/bcprov-jdk18on-1.80.jar:$T/json-20240303.jar:$T/junit-4.13.2.jar:$T/hamcrest-core-1.3.jar"
java -jar "$T/ecj-3.37.0.jar" -17 -warn:none -proc:none -classpath "$cp" -d out/classes $(find "$P" -name '*.java' ! -name MainActivity.java ! -name LabPanel.java) $(find qoin-core/frostnoise pq07-android/app/src/test -name '*.java')
java -cp "out/classes:$cp" org.junit.runner.JUnitCore me.qoin.pq.IdentityTest me.qoin.pq.NodeClientTest me.qoin.pq.WorkTest
java -cp "out/classes:$cp" me.qoin.pq.Frostnoise selftest
(cd qoin-core/reference; python3 -m unittest)
