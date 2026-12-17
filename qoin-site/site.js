'use strict';
const $=id=>document.getElementById(id),tau=2*Math.PI,{sin,cos,abs,pow,PI}=Math;
const tone=$('tone'),seek=$('seek'),volume=$('gain'),play=$('play');
let freq=741,ctx,gain,source,start,at=0,live=false,frame,prior=25;
for(let f of [174,285,396,417,528,639,741,852,963])tone.add(new Option(f+' Hz',f));
tone.value=freq;
function disc(){
 const c=$('record').getContext('2d'),n=1300,h=n/2,img=c.createImageData(n,n);
 let seed=714;
 for(let y=-h,i=0;y<h;y++)for(let x=-h;x<h;x++,i+=4){
  let r=Math.sqrt(x*x+y*y),u=r/536;if(u>1.005)continue;
  let a=Math.atan2(y,x),q=sin(a*2+.1),spec=pow(abs(sin(2*a+.36)),8),arc=pow(abs(cos(a+.68)),28),vio=pow(abs(cos(a-.61)),9);
  let f=.48+.25*sin(r*1.56)+.1*cos(r*.55)+.08*sin(r*.14)+.09*sin(r*3.1);
  if([.36,.438,.54,.65,.74,.82,.88,.95].some(z=>abs(u-z)<.005))f*=.21;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  let b=(seed/4294967296-.5)*17+f*14,sh=spec*62*f;
  let rim=pow(u,17)*(.55+.35*cos(a*3))*(.6+.4*cos(r*1.28));
  let cyan=(arc*1.1+pow(abs(cos(a+.89)),4)*.56)*f, purple=(vio+pow(abs(cos(a-.86)),14)*.45)*f;
  if(u>.996||abs(u-.965)<.002||abs(u-.327)<.003)rim+=.8;
  img.data[i]=10+b+sh+purple*130+rim*118+cyan*14;
  img.data[i+1]=14+b+sh+cyan*164+purple*42+rim*194;
  img.data[i+2]=30+2*b+sh+cyan*175+purple*200+rim*255;
  img.data[i+3]=255;
 }
 c.putImageData(img,0,0);c.translate(h,h);
 for(let i=0;i<360;i++){c.rotate(tau/360);c.fillStyle=i%5?'#91ceff78':'#d5f7ff';c.fillRect(-1,554,2,i%15===0?22:i%5===0?12:5)}
 c.strokeStyle='#91cfff48';c.lineWidth=1.5;
 for(let v of [546,585,616]){c.beginPath();c.arc(0,0,v,0,tau);c.stroke()}
 c.fillStyle='#080d21';c.beginPath();c.arc(0,0,172,0,tau);c.fill();
 const words='F I N U X   Q O I N   ✦   F R O S T O I S E   ✦   '.repeat(2);
 c.fillStyle='#b2e9ff';c.font='bold 15px monospace';c.textAlign='center';
 for(let s of words){c.fillText(s,0,-192);c.rotate(tau/words.length)}
 for(let i=0;i<12;i++){c.rotate(PI/6);c.fillStyle=i%3?'#b1c5ff':'#64ffff';c.beginPath();c.arc(0,616,i%3?3:6,0,tau);c.fill()}
}
function surface(id){
 let el=$(id),d=Math.min(2,devicePixelRatio),w=el.clientWidth,h=el.clientHeight;
 el.width=w*d;el.height=h*d;let c=el.getContext('2d');c.scale(d,d);return [c,w,h]
}
function wave(id,t=0){
 const [c,w,h]=surface(id);if(!w||!h)return;
 let s=94213,rand=()=>((s=Math.imul(s,16807)>>>0)/4294967296);
 let g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#476aff');g.addColorStop(.28,'#32faff');g.addColorStop(.62,'#6caeff');g.addColorStop(1,'#ad6dff');
 c.globalCompositeOperation='lighter'; c.fillStyle=g;
 for(let i=0;i<1500;i++){let x=rand()*w,y=rand()*h;c.globalAlpha=rand()*.55;let size=rand()**6*2+.5;c.fillRect(x,y,size,size)}
 c.strokeStyle=g;
 for(let j=0;j<68;j++){
  c.beginPath();let b=j/68;
  for(let x=0;x<w+4;x+=3){
   let a=x/w,y=h*(.535+.11*sin(11*a+3*b+t)+.068*sin(a*23-3.3*b-t)+.052*cos(a*6+b*7)+.04*sin(39*a+b+t)+.15*(b-.5));
   c.lineTo(x,y)
  }c.lineWidth=j%9?.8:1.6;c.globalAlpha=j%9?.16:.5;c.stroke();
 }
}
function progress(){
 let [c,w,h]=surface('bars');if(!w)return;
 for(let i=0;i<w;i+=4){
  let p=i/w,a=(.18+.82*abs(sin(p*16+freq/30)*cos(p*8+.5)))*(.4+.6*abs(cos(i*523.21)));
  c.fillStyle=p<at/156?'white':'hsl('+(181+85*p)+' 87% 70%)';c.fillRect(i,(1-a)*h*.5,2.25,h*a)
 }
 seek.value=at;$('time').textContent=Math.floor(at/60)+':'+String(Math.floor(at%60)).padStart(2,'0')
}
function draw(){wave('waves');wave('visual');progress()}
disc();draw();window.addEventListener('resize',draw);
function status(){
 document.body.classList.toggle('playing',live);
 play.setAttribute('aria-label',live?'Pause note':'Play note');
 play.querySelector('path').setAttribute('d',live?'M5 4h5v16H5zM14 4h5v16h-5z':'M6 3 21 12 6 21Z');
 for(const b of document.querySelectorAll('[data-hz]'))b.textContent=(live&&+b.dataset.hz===freq?'Ⅱ ':'▷ ')+b.dataset.hz+' Hz'
}
function pause(){
 if(!live)return;at=Math.min(156,ctx.currentTime-start);live=false;
 gain.gain.setTargetAtTime(0,ctx.currentTime,.008);source.stop(ctx.currentTime+.04);cancelAnimationFrame(frame);status();progress()
}
let last=0;
function tick(t){
 if(!live)return;
 at=ctx.currentTime-start;if(at>=156){pause();at=0;progress();return}
 if(t-last>80){progress();last=t;if(!matchMedia('(prefers-reduced-motion:reduce)').matches)wave('waves',.6*t/1000)}
 frame=requestAnimationFrame(tick)
}
let buf,bufFreq;
function listen(){
 try{
 ctx??=new AudioContext();ctx.resume();
 if(!buf||bufFreq!==freq){
  buf=ctx.createBuffer(2,2496000,16000);bufFreq=freq;
  for(let k=0;k<2;k++){
   let out=buf.getChannelData(k);
   for(let i=0;i<out.length;i++){
    const phase=(Math.floor(i*(freq*100+k*1111)*65536/1600000)&65535);
    out[i]=Math.trunc((phase<32768?phase-16384:49152-phase)*Math.min(1600,i,2495999-i)/6400)/32768
   }
  }
 }
 if(at>=156)at=0;source=ctx.createBufferSource();source.buffer=buf;gain=ctx.createGain();gain.gain.value=0;
 source.connect(gain).connect(ctx.destination);start=ctx.currentTime-at;source.start(0,at);
 gain.gain.setTargetAtTime(+volume.value/100,ctx.currentTime,.025);live=true;status();frame=requestAnimationFrame(tick)
 }catch{$('note').textContent='Audio unavailable'}
}
play.onclick=()=>live?pause():listen();
function tune(f,resume){pause();freq=+f;tone.value=freq;at=0;$('note').textContent=freq===741?'BLOCK #2 • LAB12':freq===963?'BLOCK #1 • LAB12':'TONE PREVIEW';progress();if(resume)listen()}
tone.onchange=()=>tune(tone.value,live);
for(const b of document.querySelectorAll('[data-hz]'))b.onclick=()=>live&&freq===+b.dataset.hz?pause():tune(b.dataset.hz,true);
let resume=false;seek.oninput=()=>{let v=+seek.value;if(live){pause();resume=true}at=v;progress()};seek.onchange=()=>{if(resume)listen();resume=false};
volume.oninput=()=>{if(live)gain.gain.setTargetAtTime(+volume.value/100,ctx.currentTime,.015);$('mute').style.opacity=+volume.value?1:.45;$('mute').setAttribute('aria-label',+volume.value?'Mute audio':'Unmute audio')};
$('mute').onclick=()=>{if(+volume.value){prior=volume.value;volume.value=0}else volume.value=prior;volume.oninput()};
$('menu').onclick=()=>$('menu').setAttribute('aria-expanded',$('links').classList.toggle('open'));
$('links').onclick=()=>{$('links').classList.remove('open');$('menu').setAttribute('aria-expanded',false)};
const downloads=[
[['My.Qoin','Sign test orders and back up your identity.','My-Qoin-LAB12.apk'],['Frostoise','Produce, play and export signed audio blocks.','Frostoise-LAB12.apk']],
[['Frostoise for Linux','Xubuntu desktop verifier and headless node. Requires Java 17+.','Frostoise-LAB12.deb']],
[['Frostoise for Windows','x64 launcher and verifier. Extract the ZIP first. Requires Java 17+. Windows execution remains untested.','Frostoise-Windows-LAB12.zip']],
[['Qoin-core','LAB12 build sources, test scripts and engineering notes.','Qoin-core-LAB12.zip']]];
let tabs=[...document.querySelectorAll('.tabs button')];
tabs.forEach((b,i)=>b.onclick=()=>{
 tabs.forEach(t=>t.setAttribute('aria-pressed',t===b));
 $('files').innerHTML=downloads[i].map(([title,description,file])=>'<div class="file"><div><b>'+title+'</b><p>'+description+'</p></div><a class="btn" download href="lab/'+file+'">Download '+file.split('.').pop().toUpperCase()+'</a></div>').join('')
});tabs[0].click();
document.querySelector('a[href="#check"]').onclick=()=>$('check').open=true;
$('verify').onchange=async e=>{
 let f=e.target.files[0],o=$('checked');if(!f)return;
 if(f.size>12000000){o.textContent='Choose a LAB12 file under 12 MB.';return}
 try{
 let digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 let rec=manifest.split('\n').find(l=>l.startsWith(digest+'  '));
 o.textContent=(rec?'Matches '+rec.slice(66):'No matching LAB12 file')+' · SHA-256 '+digest
 }catch{o.textContent='Unable to verify here. Download the checksums and compare locally.'}
};
const manifest="ca682646e6f3d6e7474a2a3919a85f76b90cb52de08b871a5119e44c0bc8929d  Frostoise-LAB12.apk\n98847663ec42a1eb3fcf3b920a531c30082750d15c5a0978e7d895279712efdf  My-Qoin-LAB12.apk\n8af120ccd7c1cc646dc743e1d2389450edd11a7f317f5f70a88e2be6809cbcbb  Frostoise-LAB12.deb\nad721def122f9741451bda32b638c7cf193c4636ab0f5843d657b1df0114877d  Frostoise-Windows-LAB12.zip\n25ad8837f6b347464f2deac6ded431a5d5645c04829b4cb0b671456850bb7fb7  Qoin-core-LAB12.zip\n733e16ac8a5c71203651066ac281e62a842658cbed7742efaed325381b7a8089  LAB12.md\nc001fe94376c209a20a2ef6bb1ddb0bbe4315d0ca4c1bc1a3b5572dc0f622cc5  example.fqc\n";
