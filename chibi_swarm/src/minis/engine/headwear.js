// What is worn on the head. Each draws itself in the four ways; `far`/`near` are drawn anew for the other side, and what sits on one side of the head stays on that side:
// the figure's own left is right in the picture from the front (dl, dr) and left from behind (ul, ur).
import { K, BK, LW, MID, SKIN, cloth, flip, map, move, isDark } from './pen.js';
import { star } from './outfits.js';
// from the owner's pictures 6 and 7 into the space of 8 (the eyes on the eyes)
const from6 = (s) => map(s, (x, y) => [(x - 919) * 0.723 + 920, (y - 959) * 0.723 + 831]), from7 = (s) => map(s, (x, y) => [(x - 917.5) * 0.871 + 920, (y - 975.5) * 0.871 + 831]);
const left = (view) => view[1] === 'l', back = (view) => view[0] === 'u';

const BAND = from6('538,524! 575,440 640,372 705,345 820,318 950,307 1100,318 1240,350 1362,402! 1425,562! 1320,500 1180,452 1060,436 950,433 800,446 680,474'), RING = '512,480! 700,548 960,572 1210,552 1440,472! 1458,556! 1220,640 960,662 700,636 500,566!';
const POD = from6('1375,398! 1450,425 1498,500 1514,590 1500,630 1470,640 1440,618 1412,520'), MAST = from6('1408,405! 1444,270 1476,122 1504,90 1540,126 1524,290 1488,452!');
const GLOWS = { pod: from6('1462,492 1476,532'), mast: from6('1498,176 1504,214'), l: from6('630,425 670,412'), r: from6('1295,436 1338,452'), dots: [[783, 385], [1173, 400]].map(([x, y]) => [(x - 919) * 0.723 + 920, (y - 959) * 0.723 + 831]) };
const pod = (p, c, f) => { p.form(f(MAST), { fill: c[0].base }); p.line(f(GLOWS.mast), c[1].base, 13); p.form(f(POD), { fill: c[0].base }); p.line(f(GLOWS.pod), c[1].base, 13); };

const HOOD = { // 7.jpeg
  out: from7('410,1185! 335,1080 322,960 345,850 372,745 445,590! 452,440 482,320 540,268 630,285 740,338! 860,300 1000,287 1130,302 1240,347! 1340,303 1440,290 1505,305 1534,380 1540,490 1530,602! 1590,730 1632,880 1640,1010 1590,1110 1500,1190 1412,1238!'),
  open: from7('372,752 470,690 560,602 700,520 800,470 890,440 1000,462 1150,530 1300,645 1400,780 1462,920 1482,1010 1448,1110 1412,1238'),
  inside: from7('372,752! 470,690 560,602 700,520 800,470 890,440 1000,462 1150,530 1300,645 1400,780 1462,920 1482,1010 1448,1110 1412,1238! 900,1200! 410,1185! 380,1090 372,960 390,850!'),
  earShade: [from7('575,285! 650,320 660,385! 760,340! 760,250! 575,250!'), from7('1488,300! 1500,400 1480,480 1455,565! 1500,605 1550,680! 1600,300!'), from7('1618,870! 1618,960 1580,1030 1510,1038! 1470,1100 1400,1260! 1700,1260! 1700,870!')],
  lines: [from7('740,338 680,372'), from7('445,590 505,500'), from7('1240,347 1228,352'), from7('1530,602 1522,594')], fold: from7('412,850 385,930 384,1010 408,1090'),
  far: from7('595,890! 540,900 470,820! 440,820! 418,900 432,970 456,1012! 415,1090 408,1170 425,1240 455,1276! 470,1226! 520,1276 590,1300! 572,1230 580,1160!'), farLine: from7('440,818! 418,900 432,970 456,1012! 415,1090 408,1170 425,1240 455,1276! 470,1226! 520,1276 590,1300! 572,1230 582,1175'),
  flick: from7('470,690 400,745 318,775! 370,812 440,818!'),
  near: from7('1296,780! 1310,900 1300,985 1268,1062 1220,1112! 1285,1125! 1292,1180 1270,1240 1222,1298! 1310,1272! 1306,1312! 1360,1290 1412,1238! 1448,1110 1482,1010 1462,920 1400,780! 1350,700!'), nearLine: from7('1285,1140 1292,1185 1270,1240 1200,1300! 1310,1275! 1306,1312! 1360,1290 1412,1238'), nearIn: from7('1296,826 1310,900 1300,985 1268,1062 1222,1112! 1300,1108 1364,1072'),
};
const seam = (p, c, s) => p.line(s, c.line, 14);
const TRIM = ['360,560! 461,560! 461,662! 360,662!', '473,642 463,590'];
// what leans to one side of the head leans to the same side of the figure whichever way it looks: written for dl
const own = { dl: (s) => s, dr: (s) => move(s, -48), ul: (s) => move(flip(s), 26), ur: (s) => move(flip(s), -22) }, facing = (view) => (left(view) ? (s) => s : flip);
const xy = (f, x, y) => f(`${x},${y}`).split(',').map(Number);
// a wide brim hides all of the hair above it. The brim, seen a little from above
const ABOVE = ['-300,-300! 2300,-300! 2300,512! -300,512!'], COVER = { dl: ABOVE, dr: ABOVE, ul: ABOVE, ur: ABOVE };
const BRIM = '356,506 480,428 700,392 985,382 1280,394 1494,432 1614,512 1566,584 1390,630 1150,646 940,644 690,632 470,590';
// a flower: five round petals and a middle, one outline round all of it
function flower(p, x, y, r, c, mid, turn = 0) { const at = (k) => [...Array(5)].map((_, i) => { const a = turn + i * Math.PI * 0.4; return [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5 + k, r * 0.5 + k]; }); p.dots([...at(14), [x, y, r * 0.6, r * 0.6]], BK); p.dots(at(0), c.base); p.dots([[x, y, r * 0.4, r * 0.4]], c.base); p.dots([[x, y, r * 0.3, r * 0.3]], mid); }
const ARC = [[520, 540], [600, 452], [712, 392], [842, 360], [978, 350], [1112, 358], [1238, 390], [1352, 450], [1440, 540]], ARC_UP = [[498, 508], [604, 556], [726, 588], [856, 604], [986, 608], [1114, 602], [1238, 584], [1356, 550], [1462, 500]];
const EARS = { up: '-74,24! -112,-110 -112,-270 -58,-372 14,-374 66,-280 80,-120 64,24!', upIn: '-40,-20! -66,-130 -64,-250 -30,-316 6,-312 34,-240 42,-120 30,-20!', bent: '-68,24! -92,-90 -78,-214 -6,-296 104,-292 200,-214 244,-92! 176,-112 118,-128 82,-118! 88,-60 72,24!', bentIn: '-32,-20! -50,-100 -36,-190 10,-236! 34,-190 40,-110 34,-20!' };
export const HEADWEAR = {
  antenna: { name: '天線頭帶', colours: ['#535763', '#5efcf6'], names: ['頭帶', '亮光'],
    front(p, view, t, c) {
      if (back(view)) { const f = left(view) ? (s) => s : flip; p.form(f(RING), { fill: c[0].base, inside: () => p.fill(f('400,575! 700,628 960,650 1210,626 1500,570! 1500,700! 400,700!'), c[0].shade) }); p.line(f('700,592 744,600'), c[1].base, 15); p.line(f('1180,602 1224,596'), c[1].base, 15);
        const q = left(view) ? (s) => move(flip(s), -36, 60) : (s) => move(flip(s), -122, 40); return pod(p, c, q); }
      const f = left(view) ? (s) => s : flip; p.form(f(BAND), { fill: c[0].base }); p.lines([f(from6('712,360 716,385! 738,396 712,440')), f(from6('1262,385 1268,410! 1235,424 1236,462'))], BK, 24); p.lines([f(GLOWS.l), f(GLOWS.r)], c[1].base, 15); p.dots(GLOWS.dots.map(([x, y]) => [left(view) ? x : 2 * MID - x, y, 10, 10]), c[1].base);
      pod(p, c, left(view) ? (s) => s : (s) => move(s, -26, 6)); } },
  hood: { name: '貓耳帽', colours: ['#3f435e'], names: ['帽子'], hood: true,
    behind(p, view, t, c) { if (back(view)) return; const f = left(view) ? (s) => s : flip; p.form(f(HOOD.out), { fill: c[0].base, inside: () => { for (const s of HOOD.earShade) p.fill(f(s), c[0].shade); } }); p.fill(f(HOOD.inside), K.mixHex(c[0].shade, BK, 0.25)); p.fill(f(from7('1180,1140! 1330,1080! 1330,1285! 1235,1290! 1150,1240!')), K.mixHex(c[0].shade, BK, 0.25)); p.line(f(HOOD.fold), BK, 26); for (const s of HOOD.lines.slice(0, 2)) p.line(f(s)); } },
  pencil: { name: '耳後鉛筆', colours: ['#f2b844', '#ef8f8f'], names: ['鉛筆', '橡皮擦'], wide: true,
    // always behind the figure's own left ear, the tip up and to the front: over the hair, under the ear (dl, ul); from under a lock before the ear nobody sees (dr); in ur that ear is on the other side of the head, and so is all of the pencil
    front(p, view, t, c, q) { // q: a cut of its own; one that covers the ear holds the pencil under a lock
      const under = view === 'dl' ? q?.smooth : view === 'ul' && q?.full; if (under) { const f = view === 'dl' ? (s) => s : (s) => move(s, -714, -8), lock = f('1352,884 1408,842 1440,796 1492,756'); p.clip(`${lock.replace(/^(\S+)/, '$1!').replace(/$/, '!')} ${f('1492,480! 1080,480! 1080,884!')}`, () => pencil(p, c, ...xy(f, 1398, 786), SLANT - Math.PI)); return p.line(lock, t.line, 25); }
      if (view === 'dl') { pencil(p, c, 1398, 786, SLANT - Math.PI); p.clip('1404,790! 1470,790! 1470,960! 1404,960!', () => { p.fill('1380,800! 1405,817! 1428,845 1431,885 1410,935! 1380,935!', SKIN.base); p.line('1405,817 1428,845 1431,885 1410,935'); }); }
      if (view === 'ul') { pencil(p, c, 684, 778, SLANT - Math.PI); p.clip('700,800! 800,800! 800,1000! 700,1000!', () => { p.fill('660,900! 690,856 728,848 758,882 758,934 730,972 696,972 660,950!', SKIN.base); p.line('712,888 728,908 720,934', SKIN.shade, 15); p.line('672,900 690,856 728,848 758,882 758,934 730,972 696,972 668,944'); }); }
      if (view === 'dr') { if (q?.id === 'spiky' && !q.up) return p.at(0, -58, 0, 1, 1, () => HEADWEAR.pencil.front(p, view, t, c, { up: true })); const lock = '1338,826 1356,794 1394,776 1440,784 1480,810'; p.clip(`${lock.replace(/810$/, '810!')} 1700,800! 1700,400! 1200,400! 1200,826!`, () => pencil(p, c, 1452, 734, -SLANT - 0.1)); p.line(lock, t.line, 25); if (!q || q.sides) p.line('1437,830 1444,853! 1474,812 1481,765'); } } },
  cap: { name: '鴨舌帽', colours: ['#d9534a', '#fff4e6'], names: ['帽子', '標誌'], hat: true,
    front(p, view, t, c) { const f = left(view) ? (s) => s : flip, dome = f('452,486! 470,392 540,292 660,216 810,172 950,164 1100,176 1250,226 1370,312 1446,420 1476,520! 1330,462 1160,428 960,418 760,428 590,456'), [a, w] = c;
      p.form(dome, { fill: a.base, inside: () => { p.fill('1180,140! 1290,280 1330,400 1300,560! 1600,560! 1600,140!', a.shade); p.lines([f('960,160 830,250 770,430'), f('960,160 1130,260 1200,440')], a.line, 14); p.fill('505,400! 560,300 680,232 780,206! 700,256 610,330 560,410!', a.light); } });
      p.form('912,148! 1006,148! 1000,180! 918,180!', { fill: a.base, w: 26 });
      if (back(view)) { p.form(f('820,424! 836,350 960,318 1090,350 1108,424! 1040,418! 1020,386 960,374 900,386 888,420!'), { fill: t.base, w: 24 }); p.line(f('880,424 1050,424'), a.line, 22); return; }
      p.form(f('452,486! 392,516 352,562 370,594! 510,560 700,532 880,528! 1010,528 1080,480 1100,424! 960,418 760,428 590,456'), { fill: a.shade, inside: () => p.fill(f('452,480! 400,516 360,552! 570,510 800,490 1100,486! 1100,400! 600,400!'), a.base) });
      const [X, Y] = [left(view) ? 850 : 1068, 318]; p.dots([[X, Y, 62, 58]], w.base); p.line(`${X - 26},${Y + 2} ${X - 6},${Y + 22}! ${X + 28},${Y - 18}`, a.base, 18); } },
  // trim: the tip of the far lock would stick out from under the brim like a splinter. It is cut off, and the lock goes up into the brim
  helmet: { name: '安全帽', colours: ['#f5c33c', '#fffaf0'], names: ['帽子', '標誌'], hat: true, trim: { ul: TRIM, ur: TRIM.map(flip), dr: ['1458,560! 1560,560! 1560,690! 1458,690!', '1446,664 1456,596'] }, // round, a ridge over the top, a short brim all round
    front(p, view, t, c) { const f = left(view) ? (s) => s : flip, [a, w] = c, rear = back(view);
      p.form(f('452,520! 462,396 536,284 660,208 810,168 960,158 1110,170 1254,216 1378,300 1454,404 1470,530! 1200,580 960,592 700,574!'), { fill: a.base, inside: () => { p.fill('1200,150! 1330,300 1372,420 1360,620! 1600,620! 1600,150!', a.shade); p.fill('520,436! 566,336 660,264 744,238! 676,300 610,380 582,470!', a.light); } });
      const ridge = f(rear ? '900,154! 884,300 878,440 878,600! 1010,600! 1008,440 1000,300 984,154!' : '902,154! 858,250 834,360 828,478! 962,484! 966,360 976,250 988,154!');
      p.form(ridge, { fill: a.base, w: 25, inside: () => { const q = f(rear ? '960,150! 968,300 972,440 972,610! 1030,610! 1030,150!' : '950,150! 934,250 924,360 920,490! 990,490! 1010,150!'); if (left(view) !== rear || rear) p.fill(q, a.shade); else p.fill(q, a.shade); } });
      const [X, Y] = [left(view) ? 895 : 1023, 494]; if (!rear) { p.dots([[X, Y, 60, 54]], a.line); p.dots([[X, Y, 48, 43]], w.base); p.line(`${X},${Y - 22} ${X},${Y + 22}`, '#4a9a63', 17); p.line(`${X - 24},${Y} ${X + 24},${Y}`, '#4a9a63', 17); }
      p.form(f(rear ? '452,500! 416,528 408,566 428,592! 620,622 800,634 960,636 1120,634 1310,620 1496,588! 1516,560 1508,526 1470,506! 1300,548 1130,566 960,570 790,566 620,546' : '452,502! 408,524 390,566 408,602! 590,640 780,656 940,656 1130,644 1330,618 1496,582! 1512,556 1504,524 1470,506! 1300,550 1130,574 940,584 770,580 600,552'), { fill: a.base, inside: () => p.fill(f(rear ? '400,570! 620,602 960,616 1310,600 1520,560! 1520,700! 400,700!' : '380,578! 590,618 780,634 940,634 1130,622 1330,596 1520,556! 1520,700! 380,700!'), a.shade) }); } },
  bow: { name: '大蝴蝶結', colours: ['#f0647e'], names: ['蝴蝶結'],
    front(p, view, t, c) { const [x, y, r, k] = { dl: [1196, 334, 0.32, 1], dr: [1142, 318, 0.24, 0.94], ul: [716, 334, -0.32, 1], ur: [766, 318, -0.24, 0.94] }[view], a = c[0];
      p.at(x, y, r, k, k, () => { p.form('-14,8! -60,58 -70,112! -40,96! -20,118! 4,30!', { fill: a.shade, w: 28 }); p.form('14,8! 60,58 70,112! 40,96! 20,118! -4,30!', { fill: a.shade, w: 28 });
        for (const s of [-1, 1]) p.form(`0,0! ${s * 50},-62 ${s * 118},-74 ${s * 138},-30 ${s * 134},30 ${s * 110},62 ${s * 48},40`, { fill: a.base, inside: () => { p.fill(`0,20! ${s * 60},22 ${s * 160},0! ${s * 160},90! 0,90!`, a.shade); } }); for (const s of [-1, 1]) p.line(`${s * 40},2 ${s * 78},-10`, a.line, 15); p.form('-32,-28! 0,-34 32,-28! 34,24! 0,32 -34,24!', { fill: a.base, w: 28 }); p.line('-14,-14 10,-16', a.light, 11); }); } },
  sprout: { name: '小嫩芽', colours: ['#8ccf6e'], names: ['葉子'], tall: true, lift: true,
    behind(p, view, t, c) { const x = left(view) ? 1000 : 918, a = c[0]; p.at(x, 262, 0, left(view) ? 1 : 1, 1, () => { p.line('0,20 4,-30 -2,-78', BK, 46); p.line('0,20 4,-30 -2,-78', a.shade, 16); p.form('-2,-78! -44,-142 -116,-150 -158,-112! -116,-66 -56,-54', { fill: a.base, inside: () => p.fill('-2,-70! -70,-88 -170,-104! -160,-30! 0,-30!', a.shade) }); p.form('-2,-78! 30,-150 96,-172 144,-146! 116,-88 62,-62', { fill: a.base, inside: () => p.fill('-2,-70! 60,-98 150,-140! 170,-40! 0,-40!', a.shade) }); }); } },
  beret: { name: '貝雷帽', colours: ['#d95c5c', '#8c3a44'], names: ['帽子', '帽邊'], hat: true, box: [280, 20, 1650, 1170],
    front(p, view, t, c) { const f = own[view], [a, b] = c;
      p.form(f('470,520! 620,484 780,460 960,450 1130,458 1300,482 1476,528! 1480,580! 1300,536 1130,512 960,504 780,514 620,538 464,574!'), { fill: b.base, inside: () => p.fill(f('440,560! 620,518 960,484 1300,516 1500,562! 1500,620! 440,620!'), b.shade) });
      p.form(f('930,130! 924,84 948,58! 980,64 984,92 978,130!'), { fill: a.shade, w: 26 });
      p.form(f('520,556! 430,552 366,478 360,384 414,280 520,194 690,130 880,108 1080,126 1260,184 1392,282 1460,400 1480,520! 1310,468 1130,442 960,434 790,446 640,476 560,512'), { fill: a.base, inside: () => { p.fill(f('350,430! 430,480 560,440 760,394 960,382 1180,396 1360,440 1500,500! 1500,620! 350,620!'), a.shade); p.fill(f('430,350! 470,280 570,214 690,180! 620,240 540,310 500,380!'), a.light); } });
      p.line(f('430,440 480,474 540,470'), a.line, 16); } },
  witch: { name: '女巫帽', colours: ['#54468a', '#f2b84b'], names: ['帽子', '帽帶'], hat: true, cover: COVER, box: [250, -140, 1690, 1170],
    front(p, view, t, c) { const f = own[view], [a, b] = c;
      p.form(f(BRIM), { fill: a.base, inside: () => p.fill(f('340,540! 480,556 700,596 985,606 1260,596 1480,556 1640,500! 1640,700! 340,700!'), a.shade) });
      p.form(f('572,462! 650,376 726,250 800,104 896,-22 1034,-92 1184,-82 1290,8! 1206,2 1142,34 1128,96! 1180,220 1270,350 1398,462! 1240,520 985,540 730,520!'), { fill: a.base, inside: () => { p.fill(f('1020,-100! 1060,60 1130,260 1220,420 1240,560! 1500,560! 1300,-100!'), a.shade); p.fill(f('690,330! 760,190 830,70 910,-8! 860,110 800,240 760,350!'), a.light); } });
      p.line(f('1128,96 1070,92 1030,66'), a.line, 18); p.line(f('800,200 860,226 920,220'), a.line, 16);
      p.form(f('622,402! 790,444 985,456 1180,444 1342,400! 1398,462! 1240,520 985,540 730,520 572,462!'), { fill: b.base, inside: () => p.fill(f('560,440! 985,520! 1240,500 1420,440! 1420,580! 560,580!'), b.shade) });
      if (!back(view)) { const [x, y] = xy(f, view === 'dl' ? 900 : 1010, 486); star(p, x, y, 74, '#fff6d6', 26); } } },
  straw: { name: '草帽', colours: ['#f0d28a', '#d9574a'], names: ['草帽', '緞帶'], hat: true, cover: COVER, box: [250, 110, 1690, 1170],
    front(p, view, t, c) { const f = own[view], [a, b] = c, rear = back(view);
      p.form(f(BRIM), { fill: a.base, inside: () => { p.fill(f('340,540! 480,560 700,602 985,612 1260,602 1480,560 1640,500! 1640,700! 340,700!'), a.shade); p.line(f('420,500 560,556 760,584 985,590 1220,582 1430,548 1556,496'), a.line, 11); p.lines(['470,540 446,566', '590,578 570,612', '730,602 718,634', '880,612 874,646', '1030,614 1034,648', '1180,606 1194,640', '1330,588 1352,622', '1460,556 1490,588'].map(f), a.line, 11); } });
      p.form(f('592,466! 600,330 686,226 836,172 985,162 1136,172 1286,226 1370,330 1380,466! 1200,516 985,530 770,516!'), { fill: a.base, inside: () => { p.fill(f('1180,150! 1270,260 1296,380 1280,540! 1500,540! 1500,150!'), a.shade); p.fill(f('650,360! 690,280 770,220 850,204! 790,260 740,320 720,390!'), a.light); p.lines(['640,300 800,340 985,352 1170,340 1330,300', '720,224 850,254 985,262 1120,254 1250,224'].map(f), a.line, 11); } });
      p.form(f('594,384! 780,430 985,442 1190,430 1376,384! 1380,466! 1200,516 985,530 770,516 592,466!'), { fill: b.base, inside: () => p.fill(f('1240,360! 1220,540! 1500,540! 1500,360!'), b.shade) });
      if (rear) { p.form(f('936,500! 880,600 866,690! 916,672! 950,700! 976,560!'), { fill: b.shade, w: 26 }); p.form(f('980,500! 1040,590 1066,676! 1014,664! 984,694! 950,560!'), { fill: b.base, w: 26 }); p.form(f('918,440! 1010,440! 1014,526! 914,526!'), { fill: b.base, w: 26 }); } } },
  flowers: { name: '花冠', colours: ['#f6a5b8', '#fff3d6', '#7cbf6a'], names: ['大花', '小花', '葉子'], box: [380, 130, 1560, 1170],
    front(p, view, t, c) { const f = facing(view), [a, b, l] = c, arc = (back(view) ? ARC_UP : ARC).map(([x, y]) => xy(f, x, y)), way = arc.map((q) => q.join(',')).join(' '); p.line(way, BK, 62); p.line(way, l.shade, 26);
      arc.forEach(([x, y], i) => { const n = arc[i + 1]; if (n) for (const s of [-1, 1]) p.at((x + n[0]) / 2, (y + n[1]) / 2, Math.atan2(n[1] - y, n[0] - x) + s * 0.95, 1, 1, () => p.form('-8,0! 22,-28 66,0! 22,28', { fill: s < 0 ? l.base : l.shade, w: 22 })); });
      const odd = view === 'dl' || view === 'ur' ? 1 : 0; arc.forEach(([x, y], i) => { if (i % 2 === 0) flower(p, x, y, 42, b, '#f2b84b', i); }); arc.forEach(([x, y], i) => { if (i % 2) flower(p, x, y, i % 4 === (odd ? 1 : 3) ? 70 : 62, a, '#fff0b8', 0.3 + i); }); } },
  bunny: { name: '兔耳髮箍', colours: ['#fbf7f5', '#f7b0c0'], names: ['兔耳', '耳內'], box: [330, -140, 1610, 1170],
    front(p, view, t, c) { const f = facing(view), [a, b] = c, s = back(view) ? -1 : 1, x0 = left(view) ? 985 : 933, rear = back(view), band = f('534,476 636,366 800,300 985,280 1180,302 1344,380 1442,494'); p.line(band, BK, 74); p.line(band, a.shade, 38); p.line(f('640,356 800,290 985,270 1180,292 1330,362'), a.base, 14);
      const ear = (x, y, turn, d, all, inner) => p.at(x, y, turn, d, 1, () => { p.form(all, { fill: a.base, inside: () => p.fill(d * s > 0 ? '30,40! 60,-120 40,-300 -20,-390! 300,-390! 300,40!' : '40,40! 64,-120 40,-300 -20,-390! 300,-390! 300,40!', a.shade) }); if (!rear) p.fill(inner, b.base); });
      ear(x0 - s * 190, 312, -s * 0.13, s, EARS.up, EARS.upIn); ear(x0 + s * 186, 312, s * 0.16, s, EARS.bent, EARS.bentIn); } },
  phones: { name: '耳罩耳機', colours: ['#4d5570', '#7fd6e8'], names: ['耳機', '亮燈'], box: [340, 130, 1580, 1170],
    front(p, view, t, c) { const f = facing(view), rear = back(view), [a, b] = c, arc = f(rear ? '700,840 652,716 622,574 642,430 734,312 876,236 1030,210 1190,226 1332,294 1432,402 1488,540 1502,680 1494,790' : '1466,800 1500,660 1484,512 1404,378 1276,272 1120,216 960,204 792,226 642,300 532,410 468,540 440,680 448,790');
      const [N, M] = rear ? [[706, 906], [1494, 866]] : [[1424, 890], [456, 866]], n = xy(f, ...N), m = xy(f, ...M), d = left(view) === rear ? 1 : -1; // d: the way the far one looks out to
      p.at(m[0], m[1], 0, d, 1, () => { p.form('-40,-78! -14,-92 6,-84! 6,84! -14,92 -40,78!', { fill: '#30364a', w: 26 }); p.form('2,-88! 40,-74 56,0 40,74 2,88!', { fill: a.base, inside: () => p.fill('-10,20! 70,20! 70,100! -10,100!', a.shade) }); });
      p.line(arc, BK, 96); p.line(arc, a.base, 38); p.line(arc.split(' ').slice(3, -4).join(' '), a.light, 11);
      p.at(n[0], n[1], left(view) ? -0.1 : 0.1, 1, 1, () => { p.form('0,-116 58,-88 84,0 58,88 0,116 -58,88 -84,0 -58,-88', { fill: '#30364a', w: 28 }); p.form('0,-84 42,-62 60,0 42,62 0,84 -42,62 -60,0 -42,-62', { fill: a.base, w: 22, inside: () => p.fill('-80,24! 80,10! 80,120! -80,120!', a.shade) }); p.dots([[0, 0, 27, 34]], BK); p.dots([[0, 0, 18, 25]], b.base); }); } },
  chef: { name: '廚師帽', colours: ['#fdfdff', '#dfe6f2'], names: ['帽子', '帽圍'], hat: true, box: [330, -150, 1620, 1170],
    front(p, view, t, c) { const f = own[view], [a, b] = c;
      p.form(f('590,320! 500,282 462,190 512,96 626,68! 654,-34 780,-104 908,-70! 1000,-126 1130,-112 1186,-20! 1300,-46 1412,18 1420,126! 1492,176 1482,280 1378,320! 1180,380 780,380!'), { fill: a.base, inside: () => { p.fill(f('1240,-60! 1330,60 1330,180 1250,300 1180,400! 1520,400! 1520,-60!'), a.shade); p.fill(f('450,250! 560,300 780,330 985,338 1190,330 1400,290! 1400,420! 450,420!'), a.shade); } });
      p.lines(['730,330 716,220 676,140', '900,340 896,210 880,90', '1080,340 1094,210 1120,100', '1240,320 1262,240 1310,170'].map(f), a.line, 17);
      p.form(f('568,296! 780,342 985,354 1190,342 1396,296! 1400,416! 1190,468 985,482 780,468 564,414!'), { fill: b.base, inside: () => { p.fill(f('1270,280! 1260,480! 1440,480! 1440,280!'), b.shade); } }); p.line(f('590,384 780,432 985,446 1190,432 1374,386'), b.line, 11); } },
  goggles: { name: '護目鏡', colours: ['#8a5a3c', '#8fd8ea', '#e0a84e'], names: ['皮帶', '鏡片', '鏡框'], box: [380, 130, 1560, 1170],
    front(p, view, t, c) { const f = facing(view), [a, g, m] = c;
      if (back(view)) { p.form(f(RING), { fill: a.base, inside: () => p.fill(f('400,575! 700,628 960,650 1210,626 1500,570! 1500,700! 400,700!'), a.shade) }); p.form(f('930,548! 1050,546! 1050,672! 930,676!'), { fill: m.base, w: 26 }); return p.line(f('970,610 1010,610'), m.line, 18); }
      p.form(f('486,560! 600,466 770,412 985,396 1200,414 1370,478 1476,580! 1470,650! 1350,556 1190,496 985,474 780,490 620,540 484,628!'), { fill: a.base, inside: () => p.fill(f('470,640! 620,520 780,466 985,450 1190,470 1350,530 1490,640! 1490,700! 470,700!'), a.shade) });
      p.form(f('880,430! 1000,430! 1000,486! 880,486!'), { fill: m.shade, w: 26 });
      for (const [x, k] of [[790, 0.94], [1078, 1]]) { const [X, Y] = xy(f, x, 452), d = left(view) ? 1 : -1; p.at(X, Y, d * (x < 900 ? -0.1 : 0.08), k, 1, () => { p.form('0,-118 92,-92 128,0 92,92 0,118 -92,92 -128,0 -92,-92', { fill: m.base, inside: () => p.fill('-140,30! 0,64 140,30! 140,140! -140,140!', m.shade) }); p.form('0,-76 60,-58 84,0 60,58 0,76 -60,58 -84,0 -60,-58', { fill: g.base, w: 24, inside: () => { p.fill('-100,30! 0,44 100,10! 100,100! -100,100!', g.shade); p.fill('-50,40! 10,-90! 44,-90! -14,60!', g.light); } }); }); } } },
  crown: { name: '小皇冠', colours: ['#f7cb48', '#e8607a'], names: ['皇冠', '寶石'], box: [380, 10, 1560, 1170],
    front(p, view, t, c) { const s = back(view) ? -1 : 1, [a, b] = c, x = { dl: 1000, dr: 960, ul: 930, ur: 906 }[view]; p.at(x, 300, s * 0.07, 1, 1, () => {
      const tips = [[-246, -178], [-120, -226], [0, -250], [120, -226], [246, -178]]; p.form('-214,44! -246,-166! -168,-70! -120,-210! -56,-86! 0,-236! 56,-86! 120,-210! 168,-70! 246,-166! 214,44! 110,74 0,82 -110,74!', { fill: a.base, inside: () => { p.fill('120,-240! 130,-60 110,100! 300,100! 300,-240!', a.shade); p.fill('-196,0! -214,-100! -186,-60 -168,16!', a.light); p.line('-220,-6 -110,22 0,30 110,22 220,-6', a.line, 14); } });
      p.dots(tips.map(([u, v]) => [u, v, 32, 32]), BK); p.dots(tips.map(([u, v]) => [u, v, 18, 18]), a.light); if (s > 0) { p.form(`${view === 'dl' ? -24 : 24},-78! ${view === 'dl' ? 20 : 68},-32! ${view === 'dl' ? -24 : 24},14! ${view === 'dl' ? -68 : -20},-32!`, { fill: b.base, w: 24 }); p.dots([[view === 'dl' ? -34 : 14, -44, 9, 9]], b.light); } }); } },
  beanie: { name: '毛球帽', colours: ['#5f8fc9', '#fdf6ec'], names: ['毛帽', '毛球'], hat: true, box: [330, -60, 1620, 1170],
    front(p, view, t, c) { const f = facing(view), [a, w] = c, ball = [...Array(10)].map((_, i) => { const q = i / 10 * Math.PI * 2; return [985 + Math.cos(q) * 78, 66 + Math.sin(q) * 74]; }), [X, Y] = xy(f, 985, 66), pom = ball.map(([x, y], i) => { const n = ball[(i + 1) % 10], mx = (x + n[0]) / 2 - 985, my = (y + n[1]) / 2 - 66; return `${x},${y}! ${985 + mx * 1.3},${66 + my * 1.3}`; }).join(' ');
      p.form(f(pom), { fill: w.base, inside: () => p.fill(`${X - 120},${Y + 24}! ${X},${Y + 50} ${X + 120},${Y + 4}! ${X + 120},${Y + 130}! ${X - 120},${Y + 130}!`, w.shade) });
      p.form(f('452,520! 462,396 534,286 656,204 812,156 985,146 1152,158 1312,214 1424,316 1480,430 1490,540! 985,530!'), { fill: a.base, inside: () => { p.fill(f('1190,140! 1330,280 1390,420 1380,620! 1600,620! 1600,140!'), a.shade); p.fill(f('520,420! 566,320 660,250 744,224! 676,290 620,360 590,440!'), a.light); p.lines(['760,190 690,310 664,450', '880,164 846,300 836,440', '1010,160 1020,300 1022,440', '1130,170 1190,300 1210,440', '1260,210 1350,340 1386,460'].map(f), a.line, 15); } });
      p.form(f('462,456! 700,416 985,404 1260,418 1482,470! 1520,540 1500,618! 1250,566 985,550 700,560 444,602! 420,530'), { fill: w.base, inside: () => { p.fill(f('400,570! 700,520 985,510 1260,526 1540,580! 1540,660! 400,660!'), w.shade); p.lines(['560,452 548,574', '680,434 672,554', '800,424 796,546', '920,420 918,542', '1040,420 1044,542', '1160,424 1170,550', '1280,438 1294,564', '1396,460 1414,588'].map(f), w.line, 13); } }); } },
};
const SLANT = 0.78;
function pencil(p, c, x, y, turn) { p.at(x, y, turn, 1, 1, () => { const [a, e] = c; p.form('-124,-44! 112,-44! 112,44! -124,44!', { fill: a.base, inside: () => { p.fill('-130,12! 130,12! 130,50! -130,50!', a.shade); p.fill('-130,-34! 130,-34! 130,-18! -130,-18!', a.light); } }); p.form('112,-44! 206,0! 112,44!', { fill: '#fbe3c2', inside: () => p.fill('166,-30! 212,-30! 212,30! 166,30!', BK) }); p.form('-124,-44! -172,-40 -174,40 -124,44!', { fill: e.base }); }); }
/** A piece with its colours put in. */
export const wearOf = (id, c) => { const h = HEADWEAR[id], w = (f) => f && ((p, view, t, q) => f(p, view, t, c, q)); return { hood: h.hood, hat: h.hat, tall: h.tall, wide: h.wide, box: h.box, trim: h.trim, cover: h.cover, lift: h.lift, c, behind: w(h.behind), front: w(h.front) }; };

// ---------- the head in the hood: the hair of 7.jpeg ----------
/** front(p, view, t, parts of the head as head.js has them): called by it instead of its own hair. */
export function hoodFront(p, view, t, c, o, f, crown) {
  const F = left(view) ? (s) => s : flip, a = c[0]; p.fill(F(HOOD.far), t.base); p.clip(F(HOOD.far), () => p.fill(F(from7('470,1000! 480,1130 520,1210 600,1260! 600,1000!')), t.shade)); p.line(F(HOOD.farLine));
  const face = `${o.face.replace(/ (\S+)$/, ' $1!').replace(/^(\S+)/, '$1!')} ${F('1240,770! 1080,600! 780,600! 600,720!')}`; p.clip(F('300,500! 1396,500! 1396,1200! 300,1200!'), () => { p.fill(face, SKIN.base); p.clip(face, () => { o.blushOn(); p.fill(f.shade, SKIN.shade); }); }); // not the ear: the hair is over it
  p.line(`${o.face.split(' ').slice(0, 13).join(' ')} ${F('1282,984')}`);
  const open = F(HOOD.inside); p.clip(open, () => {
    // the hair over the forehead reaches up into the hood
    p.fill(`${f.edge} ${F('1500,760!')} ${F('1500,300!')} ${F('400,300!')} ${F('420,700!')}`, t.base); });
  p.fill(F(HOOD.near), t.base); p.clip(F(HOOD.near), () => { p.fill(F(from7('1470,900! 1440,1000 1420,1100 1370,1200! 1340,1220 1360,1300! 1500,1300! 1500,900!')), t.shade); p.fill(F(from7('1225,1112! 1300,1120 1364,1080! 1330,1150 1285,1160!')), t.shade); });
  p.fill(F(HOOD.flick), t.base);
  p.clip(open, () => { p.line(F(HOOD.open), t.shade, 92); });
  p.fill(F(from7('330,776! 392,748 462,700 556,606 600,602 632,618 634,640 654,656 640,682 606,678 580,704 540,708 525,686! 470,745 420,780')), t.glow); p.dots([[686, 655, 19, 26, 0.3], [1003, 661, 18, 24, -0.2], [1181, 662, 20, 36, -0.6]].map(([x, y, rx, ry, r]) => { const [X, Y] = [(x - 917.5) * 0.871 + 920, (y - 975.5) * 0.871 + 831]; return [left(view) ? X : 2 * MID - X, Y, rx, ry, left(view) ? r : -r]; }), t.glow);
  for (const s of f.swirl) p.ink(s, t.line); p.lines(f.lines.slice(0, -1), t.line, 29); p.line(F(HOOD.nearIn), t.line, 29);
  p.line(F(HOOD.nearLine)); p.line(F(HOOD.open)); p.line(F(HOOD.flick.replace(/^\S+ /, '')));
}
const REAR = '640,800! 560,700 520,600 448,498! 454,366 480,262 531,215 610,230 705,276! 810,243 932,231 1045,244 1141,284! 1228,246 1315,234 1372,247 1397,312 1402,408 1394,506! 1446,617 1482,748 1489,861 1446,948 1368,1018 1200,1070 1000,1092 850,1086 740,1062! 690,980 660,890';
export function hoodRear(p, view, t, c) {
  const F = left(view) ? (s) => s : flip, a = c[0]; p.form(F(REAR), { fill: a.base, inside: () => { const G = left(view) ? (s) => s : (s) => s; p.fill(left(view) ? '1330,240! 1350,420 1300,520! 1390,640 1420,800 1360,920 1160,1010 900,1040 720,1030! 740,1130! 1600,1130! 1600,240!' : '1408,240! 1424,330 1400,420 1430,540! 1540,540! 1540,240!', a.shade); if (!left(view)) p.fill('440,900! 560,1000 800,1046 1060,1050 1190,1010! 1250,1130! 440,1130!', a.shade); if (isDark(a)) p.inks([F('756,1026:4 880,1050:30 1040,1054:30 1210,1030:4'), F('1250,1014:4 1352,970:30 1430,900:28 1452,820:4'), F('478,470:4 482,380:24 502,292:26 540,254:22 600,264:4'), F('1172,300:4 1236,276:22 1312,264:26 1360,278:22 1372,330:4'), F('760,296:4 880,266:20 1000,268:20 1090,290:4')], a.light); } });
  p.lines([F('705,276 652,306'), F('448,498 500,420'), F('1141,284 1160,300'), F('1394,506 1376,492')], BK, 29); seam(p, a, F('930,300 1000,520 1010,760 960,1010')); if (isDark(a)) p.line(F('958,310 1028,524 1038,762 990,1006'), a.light, 11); p.lines([F('700,880 742,900'), F('716,960 764,972')], a.line, 16);
}
