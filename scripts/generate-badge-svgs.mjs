// Self-contained enamel pins. Keep this geometry independent of fonts, filters
// and external resources so the same SVG works in React, PNG exports and READMEs.
import { mkdir, writeFile } from 'node:fs/promises';

const ink = '#11152d';
const white = '#fffcec';
const gold = 'url(#gold)';
const ice = 'url(#ice)';
const enamel = 'url(#enamel)';
const glass = 'url(#glass)';
const path = (d, fill, width = 0, stroke = ink) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d, color = ink, width = 3) => path(d, 'none', width, color);
const oval = (x, y, rx, ry, fill, width = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${ink}" stroke-width="${width}"/>`;
const dot = (x, y, r, fill, width) => oval(x, y, r, r, fill, width);
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
const pair = art => art + group('translate(200 0) scale(-1 1)', art);
const glint = (x, y, r, color = white) => group(`translate(${x} ${y}) scale(${r / 10})`,
  path('M0 -12 Q1 -2 10 0 Q1 2 0 12 Q-1 2 -10 0 Q-1 -2 0 -12', color));
const gradient = (id, ...colors) =>
  `<linearGradient id="${id}" x1="0.25" y1="0" x2="0.65" y2="1">${colors.map((color, i) =>
    `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;

const palettes = {
  mint: ['#eaffaa', '#53efac', '#08a699', '#064f62', '#122344'],
  azure: ['#e2ffff', '#75efff', '#289fff', '#234bb8', '#191545'],
  violet: ['#fff1ff', '#edabff', '#a573ff', '#6022b1', '#27134a'],
  sunset: ['#fff5ab', '#ffbe57', '#ff6244', '#ae2356', '#381744'],
  rose: ['#fff0fa', '#ffa6c9', '#fc558b', '#ac246a', '#3b154f'],
  solar: ['#fffdd5', '#ffe681', '#ffa624', '#bc5417', '#53202e'],
};

// Chunky number outlines stay legible even on hosts without embedded fonts.
const digits = {
  0: 'M0 -6 Q0 -10 5 -10 Q10 -10 10 -6 V6 Q10 10 5 10 Q0 10 0 6 Z',
  1: 'M1 -6 L6 -10 V10 M1 10 H11',
  2: 'M0 -6 Q0 -10 5 -10 Q10 -10 10 -6 V-4 C10 1 0 1 0 10 H10',
  3: 'M0 -10 H10 L4 -2 Q10 -3 10 3 V5 Q10 12 0 9',
  5: 'M10 -10 H1 L0 0 Q10 -4 10 4 V5 Q10 12 0 9',
  7: 'M0 -10 H11 L3 10',
};
function plate(number, metal) {
  const chars = String(number).split('');
  const w = 18 + 8 * chars.length;
  const edge = `M${100-w} 157 L${106-w} 150 H${94+w} L${100+w} 157 V176 L${92+w} 185 H${108-w} L${100-w} 176 Z`;
  return group('translate(0 3)', path(edge, ink, 5)) + path(edge, metal, 4) +
    chars.map((d,i) => group(`translate(${95 + (i-(chars.length-1)/2)*16} 167)`,line(digits[d],ink,4.5))).join('');
}

function pin(title, palette, art, count, gilded = false) {
  const [light, bright, mid, deep, dark] = palettes[palette];
  const metal = gilded ? gold : ice;
  const rays = Array.from({length:16}, (_,i) => group(`rotate(${22.5*i} 100 94)`,
    path('M100 94 L85 0 H102 Z', white))).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img" aria-labelledby="name" stroke-linejoin="round" stroke-linecap="round">
<title id="name">${title} · FirstIssue.dev</title>
<defs>
${gradient('gold','#fffada','#ffd56a','#ee8b26','#fff2a2','#ffc048')}
${gradient('ice','#ffffff','#e0f1ff','#92a8d9','#fcffff','#a1bde2')}
${gradient('enamel',light,bright,mid,deep)}
${gradient('sky',dark,deep,mid)}
${gradient('glass','#181239','#26308b','#277fea','#76ffff')}
${gradient('fire','#fffa93','#ffb32d','#ff5f35','#ce224d')}
<clipPath id="field"><circle cx="100" cy="97" r="74"/></clipPath>
<style>@media (prefers-reduced-motion:no-preference){.spark{animation:glimmer 4.8s ease-in-out infinite}@keyframes glimmer{0%,38%,62%,100%{opacity:1}50%{opacity:.25}}}</style>
</defs>
${dot(100,102,87,dark,4)}
${dot(100,97,87,metal,4)}
${dot(100,97,79,mid,3)}
${dot(100,97,74,'url(#sky)',3)}
<g clip-path="url(#field)">
<g opacity=".08">${rays}</g>
${path('M21 134 Q100 85 179 134 V175 H21 Z',deep)}
${path('M10 157 Q100 103 190 157 V178 H10 Z',dark)}
${pair(glint(49,67,5,light)+dot(73,40,2,bright)+dot(42,119,2.2,white)+dot(60,136,2,bright))}
</g>
${line('M27 61 A82 82 0 0 1 70 21',white,2.8)}
${line('M123 176 A82 82 0 0 0 175 130',white,2.5)}
${art}
${count ? plate(count,metal) : ''}
<g class="spark">${glint(34,45,10)+glint(166,140,8)+glint(154,32,4)}</g>
</svg>`;
}

// A small family of explorers. The light comes from the upper left.
const eyes = (y, x = 78) => pair(oval(x,y,6.5,9,ink)+dot(x-1.7,y-3.7,2.5,white));
const cheeks = y => pair(oval(67,y,7,3.7,'#ff8f87'));
const smile = (y = 120) => line(`M91 ${y} q9 10 18 0`,ink,4);
const crown = group('translate(0 -2)',
  path('M68 37 L86 48 L100 24 L114 48 L132 37 L125 64 Q100 59 75 64 Z',gold,4) +
  pair(dot(68,37,4,white,2.5))+dot(100,24,5,white,2.5)+path('M100 41 l6 8 -6 7 -6 -7 Z','#e34954',2));

function feline(kind) {
  const lion = kind === 'lion';
  const fox = kind === 'fox';
  const fur = lion ? gold : fox ? 'url(#fire)' : ice;
  const mane = lion ? path('M100 31 L120 43 L144 42 L151 63 L170 78 L163 102 L170 119 L149 133 L143 151 L116 154 L100 168 L83 154 L58 151 L51 133 L30 119 L37 102 L30 78 L49 63 L56 42 L80 43 Z','#e85d2a',5) : '';
  const ear = lion ? dot(67,77,17,fur,4)+dot(67,77,9,'#b44d2f') :
    path('M48 87 Q38 26 48 30 Q73 40 90 67 Z',fur,5)+path('M54 73 L51 45 L73 66 Z','#ff989b',2.7);
  return mane + pair(ear) +
    path('M100 56 Q144 56 151 91 L162 104 L151 107 L158 118 Q137 145 100 150 Q63 145 42 118 L49 107 L38 104 L49 91 Q56 56 100 56 Z',fur,4.8)+
    path('M45 116 Q66 98 100 114 Q134 98 155 116 Q138 143 100 147 Q63 143 45 116',white)+
    (fox ? pair(path('M55 55 L48 34 L68 47 Z',ink)) : pair(line('M82 61 l4 10 M95 59 l1 9','#6470a0',3)))+
    eyes(100,77)+cheeks(116)+path('M92 113 Q100 110 108 113 Q107 119 100 121 Q93 119 92 113',ink)+
    pair(line('M100 121 Q94 132 86 125',ink,3))+
    (lion ? crown : pair(line('M56 116 l-22 -3 M57 124 l-18 6',ink,3)));
}

function helmet(robot) {
  const antenna = robot ? line('M100 55 V30',ink,6)+dot(100,30,9,gold,4) : '';
  const shell = robot ? 'M48 69 Q48 52 66 52 H134 Q152 52 152 69 V122 Q152 138 134 138 H66 Q48 138 48 122 Z' :
    'M43 97 A57 58 0 1 1 157 97 Q157 150 100 151 Q43 150 43 97 Z';
  return antenna+path('M42 159 Q47 120 100 120 Q153 120 158 159 L129 174 H71 Z',ice,4)+
    pair(path('M52 78 H40 Q32 78 32 90 V111 Q32 120 40 120 H54 Z',gold,4))+
    path(shell,ice,5)+line('M68 59 Q84 46 105 47',robot?'none':white,5)+
    path('M100 66 Q147 63 147 99 Q147 133 100 132 Q53 133 53 99 Q53 63 100 66 Z',glass,5)+
    line('M65 92 Q68 78 89 77','#afefff',4)+
    (robot ? pair(line('M75 97 v8 M125 97 v8','#b1ffdd',7))+line('M93 109 q7 7 14 0','#caffdd',3) :
      line('M90 85 V113 M110 90 Q110 103 90 103','#bcffaf',5)+
      dot(90,85,5,'#bcffaf')+dot(110,90,5,'#bcffaf')+dot(90,113,5,'#bcffaf'))+
    glint(133,88,7)+path('M79 145 H121 L115 160 H85 Z',ink,3)+line('M92 152 H108','#bbffa3',4);
}
const sprout = path('M100 82 Q49 90 40 42 Q90 37 100 82 Z','#8dfa90',5)+
  path('M100 81 Q105 29 165 30 Q153 86 100 81 Z','#bafa50',5)+
  line('M63 56 Q92 68 100 87 Q105 66 140 46 M100 85 V107','#13444a',4)+
  path('M49 122 Q49 85 100 85 Q151 85 151 122 Q151 161 100 161 Q49 161 49 122 Z',ice,5)+
  line('M65 107 Q74 96 93 96',white,5)+eyes(121,80)+cheeks(132)+smile(130)+glint(148,47,6);
const rocket = group('rotate(38 100 98)',
  path('M85 131 Q70 154 100 183 Q130 154 115 131 Z','url(#fire)',4)+
  path('M94 139 L100 169 L106 139',white)+
  pair(path('M78 91 Q46 103 57 150 L82 128 Z','#ff6759',4))+
  path('M78 119 H122 L117 139 H83 Z',gold,4)+
  path('M100 16 Q143 52 121 123 Q100 132 79 123 Q57 52 100 16 Z',ice,5)+
  path('M100 16 Q115 29 122 51 Q100 44 78 51 Q85 29 100 16 Z','#ff6557',4)+
  dot(100,79,20,gold,4)+dot(100,79,14,glass,3)+glint(95,74,6)+line('M100 110 v20',ink,6));

const orbit = group('rotate(-22 100 97)',
  dot(100,97,53,enamel,5)+path('M55 73 Q74 42 113 51 Q78 57 55 90 Z',white)+
  path('M48 91 C-30 108 16 145 139 126 Q211 116 154 90 L153 99 C203 116 6 123 47 101 Z',gold,4)+
  eyes(88,81)+smile(96)+glint(136,72,8))+dot(148,48,9,gold,3);
const wings = pair(path('M80 86 Q51 93 23 62 Q15 90 35 103 L28 103 Q32 121 49 124 L44 129 Q58 143 81 131 Z',ice,5)+
  line('M35 103 L54 111 M49 124 L59 126 M34 83 L55 96',ink,3));
const eagle = wings+path('M54 107 Q54 40 109 39 L104 49 Q131 40 147 48 L134 61 Q157 79 143 108 L155 119 L137 121 L134 136 L116 134 L100 153 L84 134 L66 136 L63 121 L45 119 Z',ice,5)+
  pair(path('M62 82 Q60 119 98 101 Z',gold,4)+dot(79,97,6,ink)+dot(78,95,2,white))+
  path('M83 111 L100 101 L117 111 L100 136 Z',gold,4)+line('M81 66 L95 76 M105 76 L119 66','#91a1cc',4);
const owl = path('M41 42 L82 59 Q100 54 118 59 L159 42 L154 83 Q177 155 100 155 Q23 155 46 83 Z',enamel,5)+
  pair(dot(73,97,30,ice,4)+dot(73,97,21,gold,3)+dot(73,97,14,ink)+dot(69,92,5,white)+
    line('M57 62 L79 72',white,5)+oval(80,147,10,6,gold,3))+
  path('M89 112 L100 102 L111 112 L100 129 Z',gold,4);
const trophy = wings+path('M92 93 H108 Q103 129 126 133 H74 Q97 129 92 93 Z',gold,4)+
  path('M55 50 H145 Q146 115 100 118 Q54 115 55 50 Z',gold,5)+
  line('M68 66 Q68 85 79 94',white,5)+path('M55 42 H145 Q153 49 145 56 H55 Q47 49 55 42 Z',gold,4)+
  path('M100 63 L106 75 L120 77 L110 87 L112 100 L100 94 L88 100 L90 87 L80 77 L94 75 Z',enamel,3)+
  path('M73 130 H127 L134 147 H66 Z',gold,4);
function flame(large) {
  return (large ? wings : '') +
    path('M60 77 Q83 69 87 26 Q125 46 126 77 Q139 69 144 54 Q180 134 108 155 Q47 158 44 112 Q40 83 60 57 Z','url(#fire)',5)+
    path('M65 115 Q64 140 100 146 Q152 138 120 91 L116 106 Q110 83 93 74 Q91 95 80 102 L73 93 Z','#fff5a3')+
    eyes(115,82)+smile(121)+line('M79 79 L91 63',white,4)+(large ? glint(99,54,10) : '');
}
const jewel = path('M26 82 L64 43 H136 L174 82 L100 161 Z',glass,5)+
  path('M26 82 L64 43 H136 L174 82 Z','#80edff',4)+
  path('M66 82 L100 43 L134 82 L100 161 Z','#38acff',4)+
  path('M66 82 L100 43 L134 82 Z',white,4)+
  line('M64 43 L66 82 M136 43 L134 82 M100 82 V148',ink,3)+
  glint(66,79,17)+glint(150,57,10)+glint(49,117,7);
const dawn = dot(100,87,41,gold,5)+line('M46 88 H154 M60 100 H140 M77 113 H123','#d9532f',5)+
  path('M30 130 L75 72 L103 113 L132 87 L168 132 Q100 202 30 130 Z',glass,4)+
  path('M52 101 L75 72 L97 104 L80 98 L72 111 L66 97 Z',ice,3)+
  line('M67 142 L113 120 L101 137 L125 133','#ffa83d',5)+
  line('M96 66 Q102 65 106 71 Q108 64 116 63 M121 43 q5 -2 9 3 q1 -5 7 -7',ink,3);
const shield = path('M100 31 Q128 51 157 52 Q165 128 100 164 Q35 128 43 52 Q72 51 100 31 Z',ice,5)+
  path('M100 48 Q119 61 144 64 Q145 116 100 147 Q55 116 56 64 Q81 61 100 48 Z',enamel,4)+
  line('M75 94 L93 112 L127 77',ink,20)+line('M75 94 L93 112 L127 77',white,12)+glint(58,60,10);
const sword = group('rotate(42 100 97)',
  path('M100 2 L119 38 L113 116 H87 L81 38 Z',ice,5)+
  path('M100 7 V112 H111 L116 38 Z','#7caffd')+line('M100 44 L100 107',ink,3)+
  path('M91 113 H109 V158 H91 Z','#9855cf',4)+line('M91 141 L109 131 M91 153 L109 143',ink,3)+
  dot(100,161,12,gold,4)+path('M56 99 L75 112 H125 L144 99 L140 126 H60 Z',gold,4)+
  dot(100,117,15,gold,4)+dot(100,117,8,enamel,2))+glint(136,42,12);
const regalia = path('M34 62 L72 90 L100 40 L128 90 L166 62 L148 136 Q100 122 52 136 Z',gold,5)+
  path('M49 126 Q100 113 151 126 L151 144 Q100 132 49 144 Z',gold,4)+
  pair(dot(34,62,9,ice,4)+dot(68,107,6,white,3))+dot(100,40,11,ice,4)+
  path('M100 70 L119 95 L100 119 L81 95 Z',enamel,4)+glint(96,90,7)+glint(149,83,9);
const cube = (x,y,s,fill) => group(`translate(${x} ${y}) scale(${s})`,
  path('M0 -34 L31 -17 V17 L0 34 L-31 17 V-17 Z',fill,4)+
  path('M0 -33 L30 -17 L0 0 L-30 -17 Z',white)+
  line('M-31 -17 L0 0 L31 -17 M0 0 V33',ink,4)+line('M-23 -5 V10 L-15 15',white,3));
const blocks = cube(69,120,1,glass)+cube(131,120,1,enamel)+cube(100,68,1,gold)+glint(73,56,9);
const castle = line('M100 76 V23',ink,5)+path('M100 23 L143 35 L100 48 Z','#ff684b',4)+
  path('M65 139 V94 H78 V58 H122 V94 H135 V139 Z',gold,5)+
  pair(path('M38 71 H51 V82 H65 V71 H78 V100 L73 106 V142 H43 V106 L38 100 Z',ice,4)+
    line('M43 103 H72 M58 117 V128',ink,5))+line('M100 75 V89',ink,7)+
  path('M86 141 V121 A14 14 0 0 1 114 121 V141 Z',glass,4)+line('M36 143 H164',ink,6);
const book = path('M32 57 H168 V143 Q134 139 100 154 Q66 139 32 143 Z',gold,5)+
  pair(path('M42 46 Q81 46 100 65 V143 Q81 125 42 129 Z',ice,4)+
    line('M57 71 L83 77 M57 86 L83 92 M57 101 L75 105',ink,4))+
  path('M116 55 L140 47 V107 L128 94 L116 106 Z',enamel,4);

const pins = [
  ['first-contribution','First Contribution','mint',sprout],
  ['first-merge','First Merge','violet',helmet(false)],
  ['contributor-5','Active Contributor','mint',feline('fox'),5],
  ['contributor-10','Dedicated Contributor','azure',rocket,10],
  ['contributor-25','Prolific Contributor','violet',orbit,25],
  ['contributor-50','Elite Contributor','sunset',eagle,50,true],
  ['contributor-100','Centurion','solar',feline('lion'),100,true],
  ['merge-master-5','Merge Master','rose',feline('cat'),5],
  ['merge-master-10','Merge Champion','azure',owl,10],
  ['merge-master-25','Merge Legend','violet',trophy,25,true],
  ['streak-7','Week Warrior','sunset',flame(false),7],
  ['streak-30','Month Master','solar',flame(true),30,true],
  ['perfect-score','Perfect Score','azure',jewel,null,true],
  ['early-adopter','Early Adopter','sunset',dawn,null,true],
  ['pow-1','Verified Contributor','mint',shield],
  ['pow-10','Impact Maker','violet',sword,10],
  ['pow-20','Proof of Work Legend','rose',regalia,20,true],
  ['project-1','Project Builder','mint',blocks],
  ['project-5','Project Architect','azure',castle,5],
  ['firstmate-mentor','FirstMate Mentor','mint',helmet(true)],
  ['curator','Curator','rose',book],
];

const dir = new URL('../public/badges/', import.meta.url);
await mkdir(dir, {recursive: true});
for (const [id, ...options] of pins) {
  await writeFile(new URL(id + '.svg', dir), pin(...options) + '\n');
}
