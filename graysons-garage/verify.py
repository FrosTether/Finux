"""Offline smoke test, Python 3.10+ and Node 22."""
from pathlib import Path
import json
import subprocess
import tempfile
import zipfile

js = Path(__file__).with_name("index.html").read_text().split("<script>")[1].split("</script>")[0]
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    with zipfile.ZipFile(root / "example.zip", "w") as archive:
        for i in range(16):
            for item in ("0", "1", "manifest"):
                archive.writestr(f"saves/test/SARC{i:04}~abc/v1/{item}", b"ASAV")
    subprocess.run(["node", "--input-type=commonjs"], input=js + """
const fs=require('node:fs'), check=require('node:assert/strict')
async function verify(){
 const archive=[{name:'Victory.zip',bytes:new Uint8Array(fs.readFileSync('example.zip'))}]
 const loose=['0','1','manifest'].map((name,i)=>({name,bytes:new Uint8Array(Buffer.from(
  ['ASAV','Party Hard','SARC0005'][i],i===1?'utf16le':'utf8'))}))
 check.equal(inspect(archive).split(' · ').length,16)
 check.equal(inspect(loose),'ASAV · SARC0005 · Party Hard')
 for(const entries of [archive,loose]){
  const data=await pack(entries)
  check.deepEqual(await unpack(data),entries)
  await check.rejects(unpack(data.slice(0,-5)))
 }
 fs.writeFileSync('session.json',JSON.stringify(session('Twitch',3600,123)))
}
verify().catch(e=>{console.error(e);process.exitCode=1})
""", text=True, cwd=root, check=True)
    report = json.loads((root / "session.json").read_text())
    assert report["cap_atoms"] == "3300000000000000"
    assert report["seconds"] == 3600
    print("Synthetic ZIP, loose save, GG01 recovery, truncation and session checks passed.")
