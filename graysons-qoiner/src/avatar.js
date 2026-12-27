// The avatar: a drawn portrait of Lucia or Jason. Every value here is one of a few steps or colours, so the finished
// drawing never holds face measurements, only choices such as "eyes a bit wider apart".
export const FEATURES = {
  jaw: 'Jaw width', length: 'Face length', gap: 'Eye spacing', eyes: 'Eye size', nose: 'Nose width', mouth: 'Mouth width', brow: 'Brow height',
};
export const COLOURS = {
  skin: { porcelain: '#f3d3bd', warm: '#e0ac86', olive: '#c68f64', brown: '#9a6240', deep: '#5f3a27' },
  hair: { black: '#1d1a20', brown: '#4b2e22', auburn: '#7d3a22', blonde: '#c99a55', grey: '#8d9096' },
  iris: { brown: '#5a3825', hazel: '#86683a', green: '#4c7d58', blue: '#3f79ab', grey: '#75838d' },
};
export const START = {
  lucia: { skin: 'olive', hair: 'black', iris: 'brown' },
  jason: { skin: 'warm', hair: 'brown', iris: 'hazel' },
};
export const plain = () => Object.fromEntries(Object.keys(FEATURES).map((k) => [k, 0]));

export function valid({ who, face, colours }) {
  return Object.hasOwn(START, who) && Object.keys(FEATURES).every((k) => Number.isInteger(face?.[k]) && Math.abs(face[k]) <= 2) &&
    Object.keys(COLOURS).every((k) => Object.hasOwn(COLOURS[k], colours?.[k]));
}

const shade = (hex, by) => '#' + [1, 3, 5].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16);
  return Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by).toString(16).padStart(2, '0');
}).join('');

export function portrait(avatar) {
  if (!valid(avatar)) throw new Error('That avatar has a value Qoiner doesn’t know.');
  const { who, face: f, colours } = avatar, her = who === 'lucia';
  const skin = COLOURS.skin[colours.skin], hair = COLOURS.hair[colours.hair], iris = COLOURS.iris[colours.iris];
  const dark = shade(skin, -0.2), darker = shade(skin, -0.42), lit = shade(hair, 0.16), lip = her ? '#a8434a' : shade(skin, -0.34);
  const n = (v) => Math.round(v * 10) / 10;
  const top = 124, chin = 326 + f.length * 7, eyeY = 226 + f.length * 2, browY = eyeY - 27 - f.brow * 3;
  const cheek = (her ? 70 : 76) + f.jaw * 2, jaw = (her ? 43 : 58) + f.jaw * 5, tip = her ? 15 : 25;
  const eyeX = 33 + f.gap * 2.5, ew = 17 + f.eyes * 1.5, eh = 8.5 + f.eyes * 1.2;
  const noseY = eyeY + 48 + f.length * 2, nw = 11 + f.nose * 2, mouthY = noseY + 27 + f.length, mw = 23 + f.mouth * 3;
  const head = `M200 ${top}C${n(200 + cheek * 0.75)} ${top} ${n(200 + cheek)} 170 ${n(200 + cheek)} ${eyeY}C${n(200 + cheek)} ${n(chin - 52)} ${n(200 + jaw)} ${n(chin - 34)} ${n(200 + jaw * 0.86)} ${n(chin - 22)}L${200 + tip} ${chin}Q200 ${n(chin + 5)} ${200 - tip} ${chin}L${n(200 - jaw * 0.86)} ${n(chin - 22)}C${n(200 - jaw)} ${n(chin - 34)} ${n(200 - cheek)} ${n(chin - 52)} ${n(200 - cheek)} ${eyeY}C${n(200 - cheek)} 170 ${n(200 - cheek * 0.75)} ${top} 200 ${top}Z`;
  const eye = (side) => {
    const x = n(200 + side * eyeX), out = n(x + side * ew), inn = n(x - side * ew);
    return `<path d="M${inn} ${eyeY + 2}Q${x} ${n(eyeY - eh * 1.5)} ${out} ${eyeY - 1}Q${x} ${n(eyeY + eh * 1.3)} ${inn} ${eyeY + 2}Z" fill="#f7f3ee"/>
<circle cx="${x}" cy="${eyeY}" r="${n(eh * 0.86)}" fill="${iris}"/><circle cx="${x}" cy="${eyeY}" r="${n(eh * 0.42)}" fill="#120e10"/><circle cx="${n(x + 2.6)}" cy="${n(eyeY - 2.6)}" r="1.7" fill="#fff"/>
<path d="M${inn} ${eyeY + 2}Q${x} ${n(eyeY - eh * 1.5)} ${out} ${eyeY - 1}${her ? `l${side * 6} -5` : ''}" fill="none" stroke="#1b1416" stroke-width="${her ? 3.6 : 2.6}" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M${n(x - side * (ew + 1))} ${browY + 3}Q${n(x + side * 3)} ${browY - (her ? 8 : 5)} ${n(x + side * (ew + 6))} ${browY + 2}" fill="none" stroke="${shade(hair, -0.15)}" stroke-width="${her ? 5 : 8}" stroke-linecap="round"/>`;
  };
  const clothes = her
    ? `<path d="M88 480C92 426 118 408 150 400L250 400C282 408 308 426 312 480Z" fill="${skin}"/><path d="M140 402Q142 446 200 448Q258 446 260 402L276 410L284 480H116L124 410Z" fill="#e9f3ef"/>`
    : `<path d="M62 480C66 424 104 404 152 394H248C296 404 334 424 338 480Z" fill="#2f5d62"/><path d="M152 394Q200 440 248 394L238 388H162Z" fill="${dark}"/>`;
  const back = her ? `<path d="M200 92C118 88 100 156 106 232C110 300 92 350 104 404C132 418 150 410 160 396L240 396C250 410 268 418 296 404C308 350 290 300 294 232C300 156 282 88 200 92Z" fill="${shade(hair, -0.18)}"/>` : '';
  const front = her
    ? `<path d="M206 98C140 92 112 140 118 238C126 196 150 172 176 156C198 144 212 128 216 116C224 150 262 168 282 238C290 140 264 98 206 98Z" fill="${hair}"/><path d="M196 108C158 116 136 146 130 184" fill="none" stroke="${lit}" stroke-width="4" stroke-linecap="round"/>`
    : `<path d="M${n(200 - cheek - 3)} 214C112 128 152 92 206 94C262 92 292 132 ${n(200 + cheek + 3)} 214L${n(200 + cheek - 7)} 186C268 160 254 152 236 150C208 158 168 152 146 160C134 168 130 178 ${n(200 - cheek + 7)} 188Z" fill="${hair}"/><path d="M158 124C178 108 208 104 236 112" fill="none" stroke="${lit}" stroke-width="5" stroke-linecap="round"/>`;
  const stubble = her ? '' : `<path d="M${n(200 - cheek + 2)} ${eyeY + 34}C${n(200 - jaw)} ${n(mouthY - 22)} 172 ${n(mouthY - 20)} 200 ${n(mouthY - 14)}C228 ${n(mouthY - 20)} ${n(200 + jaw)} ${n(mouthY - 22)} ${n(200 + cheek - 2)} ${eyeY + 34}L${n(200 + jaw)} ${chin + 8}H${n(200 - jaw)}Z" fill="${shade(hair, -0.1)}" opacity=".2" clip-path="url(#q-head)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 480" role="img" aria-label="Portrait based on ${her ? 'Lucia' : 'Jason'}">
<defs><linearGradient id="q-sky" x2="0" y2="1"><stop stop-color="#1b3358"/><stop offset=".55" stop-color="#8a5583"/><stop offset="1" stop-color="#ff9270"/></linearGradient><clipPath id="q-head"><path d="${head}"/></clipPath></defs>
<path fill="url(#q-sky)" d="M0 0H400V480H0Z"/><circle cx="200" cy="222" r="150" fill="#ffc58f"/><path d="M50 262h300M54 288h292M66 314h268M84 340h232" stroke="#8a5583" stroke-width="7" opacity=".45"/>
${back}<path d="M162 ${n(chin - 50)}V400Q200 430 238 400V${n(chin - 50)}Z" fill="${dark}"/>${clothes}
<ellipse cx="${n(200 - cheek)}" cy="${eyeY + 18}" rx="11" ry="20" fill="${dark}"/><ellipse cx="${n(200 + cheek)}" cy="${eyeY + 18}" rx="11" ry="20" fill="${dark}"/>
<path d="${head}" fill="${skin}"/><path d="M200 ${top}H300V${chin + 10}H214C250 ${chin - 60} 262 ${eyeY + 20} 246 ${top}Z" fill="${dark}" opacity=".45" clip-path="url(#q-head)"/>${stubble}
${eye(-1)}${eye(1)}
<path d="M${n(200 + nw * 0.3)} ${eyeY + 6}L${n(200 + nw * 0.55)} ${noseY - 8}" stroke="${dark}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M${n(200 - nw)} ${noseY - 2}Q200 ${noseY + 9} ${n(200 + nw)} ${noseY - 2}" fill="none" stroke="${darker}" stroke-width="3.4" stroke-linecap="round"/>
<path d="M${200 - mw} ${mouthY}Q${200 - 8} ${mouthY - (her ? 9 : 5)} 200 ${mouthY - (her ? 5 : 2)}Q208 ${mouthY - (her ? 9 : 5)} ${200 + mw} ${mouthY}Q200 ${mouthY + (her ? 16 : 10)} ${200 - mw} ${mouthY}Z" fill="${lip}"/><path d="M${200 - mw} ${mouthY}Q200 ${mouthY + 4} ${200 + mw} ${mouthY}" fill="none" stroke="${darker}" stroke-width="2"/>
${front}</svg>`;
}
