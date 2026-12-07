/*
 * Scene configuration — every coordinate is in source-image pixels (x → right, y → down).
 * main.js converts them to % of each scene wrapper, so everything tracks at any size.
 *
 * text items   : { id, t: 'script' | 'arabic' | 'serif' | 'orn' | 'border', b: [x0,y0,x1,y1], dir? }
 *                order in the array = reveal order. dir for 'orn': 'out' (default) | 'ltr' | 'rtl'
 * sway         : soft things only. poly (feathered mask), o = anchor, r = degrees, d = seconds,
 *                mode 'rot' (default) | 'skew' | 'drift' (tx/ty px)
 * swing        : cut-out hanging objects (assets/derived/s<id>-<obj>.*) over the inpainted plate
 * glows        : radial light overlays (screen) with noise-driven flicker
 * fountain     : see js/water.js
 * NO animated region contains baked text.
 */
window.INVITE = {
  maps: {
    nikah: 'https://maps.app.goo.gl/mZhPt1xdCMBcd6u7A',
    walima: 'https://share.google/PVEwq9xcKpAtY2atr'
  },
  // page joins: each scene slides up under the previous one by `overlap` source px and
  // dissolves in over it (eased mask), so the whole invitation reads as one continuous scroll.
  // asset version: bump whenever an image in assets/ changes, so browsers fetch the new file
  version: '20261207b',
  overlap: { '2': 180, '3': 140, '4': 130, '5': 180, 'dua': 160, 'closing': 110 },
  // joins between very different pages pass through a colour instead of a double exposure:
  // page 3's cream floor dims into the Nikah wall's deep green; the Nikah page starts below it.
  through: { '4': '#20260f' },
  scenes: [
    /* ------------------------------------------------------------------ 1 · curtains */
    {
      id: '1', w: 941, h: 1672, gate: true,   // the opening gate (tools/gate_cut.py), not a scroll page
      webp: 'assets/derived/s1.webp', png: 'assets/1.png', bg: 'assets/derived/bg-1.jpg',
      title: 'Save the Date',
      alt: 'Save the Date. Sage velvet curtains tied back with gold rope and tassels. Arabic monogram سح. Hasan & Sanobar. Save the Date — 28th December 2026.',
      text: [
        { id: 'mono', t: 'arabic', b: [389, 663, 574, 830], glyph: { src: 'glyph-1-mono', b: [381, 655, 582, 838] } },
        { id: 'names', t: 'script', b: [208, 873, 729, 943] },
        { id: 'orn', t: 'orn', b: [326, 979, 620, 1024] },
        { id: 'std', t: 'serif', b: [266, 1051, 686, 1074] },
        { id: 'date', t: 'serif', b: [296, 1100, 658, 1138] },
        { id: 'refl', t: 'serif', b: [290, 1150, 664, 1206], faint: true }   // the date's faint floor reflection
      ],
      sway: [
        // curtains breathe (opposite phase), skew from the top
        { id: 'curtL', mode: 'skew', r: 0.22, d: 7, dl: 0, f: 18, o: [0, 0],
          poly: [[0, 0], [452, 0], [420, 120], [372, 300], [318, 470], [262, 640], [205, 790], [170, 840], [150, 960], [150, 1080], [178, 1260], [212, 1460], [246, 1672], [0, 1672]],
          kids: [ // tassels swing from the knot, inheriting the curtain breathing
            { id: 'tasL', r: 1.1, d: 4.6, dl: -1.2, f: 14, o: [80, 870],
              poly: [[40, 880], [120, 880], [148, 1000], [150, 1180], [48, 1185], [8, 1080], [10, 960]] }
          ] },
        { id: 'curtR', mode: 'skew', r: -0.22, d: 7, dl: -3.5, f: 18, o: [941, 0],
          poly: [[488, 0], [941, 0], [941, 1672], [700, 1672], [730, 1460], [762, 1260], [790, 1080], [792, 960], [770, 840], [735, 790], [680, 640], [620, 470], [565, 300], [520, 120]],
          kids: [
            { id: 'tasR', r: 1.1, d: 5.1, dl: -2.4, f: 14, o: [862, 870],
              poly: [[820, 880], [905, 880], [935, 980], [930, 1180], [796, 1180], [792, 1060], [800, 960]] }
          ] },
        // leaf shadows on the wall
        { id: 'leaf1', r: 1.1, d: 6.2, dl: -1, f: 26, o: [440, 420],
          poly: [[290, 350], [445, 350], [450, 470], [400, 610], [300, 610], [282, 480]] },
        { id: 'leaf2', r: -1.0, d: 6.8, dl: -2, f: 26, o: [740, 1250],
          poly: [[490, 1230], [742, 1230], [742, 1470], [600, 1480], [482, 1420]] }
      ],
      sweeps: [
        { id: 'wall', kind: 'wall', every: 13, dur: 8, blend: 'soft-light', alpha: 0.55, f: 40,
          poly: [[420, 80], [520, 80], [600, 300], [690, 560], [745, 800], [770, 1100], [720, 1600], [260, 1600], [180, 1100], [200, 800], [260, 560], [340, 300]] }
      ],
      glows: [],
      particles: null,
      monogram: { x: 470, y: 1462 }
    },

    /* ------------------------------------------------------------------ 2 · envelope */
    {
      id: '2', w: 941, h: 1670,
      webp: 'assets/derived/s2.webp', png: 'assets/2.png', bg: 'assets/derived/bg-2.jpg',
      title: 'Save the Date',
      alt: 'Save the Date. A cream envelope with pink and white flowers and a wax seal bearing the monogram سح. Hasan & Sanobar. Save the Date — 26th & 28th December 2026.',
      text: [
        { id: 'seal', t: 'arabic', b: [440, 555, 606, 705], glyph: { src: 'glyph-2-seal', b: [432, 547, 614, 713] } },
        { id: 'names', t: 'script', b: [172, 865, 816, 975] },
        { id: 'orn', t: 'orn', b: [267, 1005, 683, 1066] },
        { id: 'std', t: 'serif', b: [190, 1111, 747, 1143] },
        { id: 'date', t: 'serif', b: [165, 1181, 779, 1236] }
      ],
      sway: [
        { id: 'bouquet', r: 0.55, d: 5.6, dl: 0, f: 22, o: [260, 560],
          poly: [[20, 90], [330, 90], [400, 180], [500, 300], [500, 400], [450, 470], [372, 500], [330, 560], [200, 580], [60, 470], [20, 330]] },
        { id: 'sprig', r: -0.7, d: 4.9, dl: -1.7, f: 18, o: [340, 740],
          poly: [[18, 700], [386, 700], [386, 772], [240, 800], [190, 842], [158, 866], [146, 1000], [140, 1070], [14, 1070]] },
        { id: 'br', r: 0.6, d: 5.3, dl: -2.6, f: 20, o: [660, 1520],
          poly: [[790, 1150], [935, 1150], [935, 1600], [450, 1600], [410, 1420], [540, 1320], [700, 1260], [786, 1244]] },
        { id: 'window', mode: 'drift', tx: 5, ty: 3, d: 9, dl: 0, f: 34, o: [700, 200],
          poly: [[420, 0], [941, 0], [941, 560], [790, 560], [752, 380], [640, 270], [500, 150], [420, 76]] }
      ],
      sweeps: [
        { id: 'seal', kind: 'circle', cx: 510, cy: 632, r: 128, every: 6, dur: 1.6, blend: 'screen', alpha: 0.55 }
      ],
      glows: [],
      particles: { petals: 9, column: [180, 780] },
      monogram: { x: 290, y: 1506, w: 0.2 }
    },

    /* ------------------------------------------------------------------ 3 · main invitation */
    {
      id: '3', w: 941, h: 1672,
      webp: 'assets/derived/s3.webp', png: 'assets/3.png', bg: 'assets/derived/bg-3.jpg',
      title: 'Wedding Invitation',
      alt: 'بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ — In the name of Allah, the Most Gracious, the Most Merciful. With the blessings of Late Moti Hameed Khan, Mrs Roshan Moti Khan, Mr and Mrs Najma Mohiyuddin Hameed Khan. We cordially invite you to the wedding of Hasan, S/O Mrs. Uruj & Zakir Moti Khan, & Sanobar, D/O Mrs. Rehana & Dr. Asif Jatu.',
      text: [
        { id: 'bism', t: 'arabic', b: [235, 283, 706, 352], glyph: { src: 'glyph-3-bism', b: [227, 275, 714, 360] }, shimmer: true },
        { id: 'orn1', t: 'orn', b: [370, 370, 569, 393] },
        { id: 'bless', t: 'serif', b: [291, 410, 655, 428] },
        { id: 'l1', t: 'serif', b: [268, 455, 674, 476] },
        { id: 'l2', t: 'serif', b: [278, 499, 665, 519] },
        { id: 'l3', t: 'serif', b: [207, 543, 736, 568] },
        { id: 'l4', t: 'serif', b: [353, 577, 588, 596] },
        { id: 'orn2', t: 'orn', b: [318, 626, 616, 659] },
        { id: 'inv1', t: 'serif', b: [215, 684, 727, 704] },
        { id: 'inv2', t: 'serif', b: [264, 721, 676, 740] },
        { id: 'hasan', t: 'script', b: [304, 781, 633, 891] },
        { id: 'so', t: 'serif', b: [170, 915, 772, 940] },
        { id: 'ampL', t: 'orn', dir: 'rtl', b: [272, 994, 406, 1004], with: 'next' },
        { id: 'ampR', t: 'orn', dir: 'ltr', b: [534, 994, 661, 1004] },
        { id: 'amp', t: 'script', b: [434, 962, 506, 1027] },
        { id: 'sanobar', t: 'script', b: [160, 1040, 672, 1186] },
        { id: 'do', t: 'serif', b: [192, 1191, 753, 1217] }
      ],
      sway: [
        { id: 'blossomL', r: 0.55, d: 6, dl: 0, f: 22, o: [110, 0],
          poly: [[0, 0], [248, 0], [250, 250], [212, 300], [196, 420], [150, 560], [128, 672], [0, 672]] },
        { id: 'blossomT', r: -0.5, d: 5.4, dl: -1.8, f: 18, o: [400, 0],
          poly: [[252, 0], [566, 0], [566, 110], [510, 228], [440, 252], [330, 196], [262, 246]] },
        { id: 'vineT', r: -0.6, d: 5.8, dl: -2.5, f: 18, o: [820, 0],
          poly: [[640, 0], [941, 0], [941, 230], [790, 236], [700, 196], [640, 150]] },
        { id: 'vineR', r: -0.7, d: 6.4, dl: -0.7, f: 18, o: [941, 330],
          poly: [[820, 320], [941, 320], [941, 770], [840, 760], [806, 600], [798, 420]] },
        { id: 'bushR', r: 0.5, d: 5.2, dl: -1.1, f: 18, o: [860, 1540],
          poly: [[806, 998], [941, 998], [941, 1560], [660, 1560], [612, 1420], [700, 1310], [786, 1250]] }
      ],
      glows: [],
      fountain: 'f3',
      particles: { petals: 10, column: [170, 780], pool: { cx: 190, cy: 1500, rx: 200, ry: 30 } },
      monogram: { x: 530, y: 1404, w: 0.22 }
    },

    /* ------------------------------------------------------------------ 4 · nikah */
    {
      id: '4', w: 941, h: 1672, dark: true,
      webp: 'assets/derived/s4-plate.webp', png: 'assets/derived/s4-plate.png', bg: 'assets/derived/bg-4.jpg',
      title: 'Nikah',
      alt: 'Nikah. 26th December. JVPD (Juhu). After Namaaz e Magrib. A dark green hall with a golden chandelier, wall lanterns, flowers and candles.',
      text: [
        { id: 'nikah', t: 'script', b: [191, 448, 751, 674] },
        { id: 'd26', t: 'serif', b: [416, 724, 584, 787] },
        { id: 'dec', t: 'script', b: [255, 790, 688, 891] },
        { id: 'jvpd', t: 'serif', b: [323, 944, 623, 980] },
        { id: 'after', t: 'serif', b: [259, 1016, 680, 1053] }
      ],
      swing: [
        // free: drawn above the page-join fade, so the chandelier is always fully visible
        { id: 'chand', src: 's4-chand', box: [300, 0, 663, 246], pivot: [468, 0], amp: 1.2, period: 5.6, phase: 0, free: true,
          glows: [[329, 50, 26], [353, 67, 20], [390, 27, 26], [470, 12, 28], [550, 25, 26], [588, 69, 20], [606, 46, 26]],
          glints: [[314, 140], [346, 166], [372, 178], [405, 186], [432, 200], [470, 224], [512, 200], [540, 188], [566, 180], [592, 166], [618, 142], [452, 170], [490, 174]],
          halo: { x: 468, y: 110, r: 230, i: 0.42 } }
      ],
      glows: [
        { x: 55, y: 818, r: 60, i: 0.75, k: 'lantern' }, { x: 888, y: 816, r: 60, i: 0.75, k: 'lantern' },
        { x: 36, y: 580, r: 70, i: 0.28, k: 'soft' }, { x: 908, y: 600, r: 70, i: 0.28, k: 'soft' },
        { x: 160, y: 1380, r: 46, i: 0.9, k: 'candle' }, { x: 218, y: 1402, r: 40, i: 0.9, k: 'candle' },
        { x: 272, y: 1372, r: 46, i: 0.9, k: 'candle' }, { x: 915, y: 1128, r: 40, i: 0.45, k: 'lantern' }
      ],
      sway: [
        { id: 'flowL', r: 0.6, d: 5.6, dl: 0, f: 18, o: [140, 0],
          poly: [[0, 0], [294, 0], [294, 60], [262, 170], [210, 310], [130, 316], [0, 260]] },
        { id: 'flowR', r: -0.55, d: 6.1, dl: -2, f: 18, o: [800, 0],
          poly: [[668, 0], [941, 0], [941, 430], [842, 424], [800, 340], [702, 206], [668, 120]] },
        { id: 'flowBR', r: 0.45, d: 5.2, dl: -1, f: 18, o: [860, 1480],
          poly: [[700, 1230], [941, 1230], [941, 1490], [640, 1490], [660, 1360]] }
      ],
      particles: { dust: 26, column: [180, 760] },
      button: { x: 470, y: 1142, w: 400, h: 66, href: 'nikah', style: 'gold' },
      hotspots: [{ b: [313, 934, 633, 990], href: 'nikah', label: 'Open Nikah venue JVPD (Juhu) in Maps' }],
      monogram: { x: 560, y: 1468, tone: 'light' },
      fadeTop: '#413510', fadeBottom: '#735a32'
    },

    /* ------------------------------------------------------------------ 5 · walima */
    {
      id: '5', w: 941, h: 1672,
      webp: 'assets/derived/s5-plate.webp', png: 'assets/derived/s5-plate.png', bg: 'assets/derived/bg-5.jpg',
      title: 'Walima',
      alt: 'Walima. Monday 28th December 2026, from 8:00pm onwards. At, Lokhandwala Garden, Andheri West. A cream hall with hanging lanterns, candles, flowers and a sage curtain.',
      text: [
        { id: 'walima', t: 'script', b: [263, 441, 716, 586] },
        { id: 'orn1', t: 'orn', b: [320, 606, 632, 651] },
        { id: 'monday', t: 'serif', b: [388, 686, 567, 737] },
        { id: 'date', t: 'serif', b: [230, 747, 731, 804] },
        { id: 'time', t: 'serif', b: [269, 829, 690, 875] },
        { id: 'orn2', t: 'orn', b: [333, 896, 611, 941] },
        { id: 'at', t: 'serif', b: [445, 971, 502, 1009] },
        { id: 'lokh', t: 'serif', b: [223, 1030, 735, 1073] },
        { id: 'andheri', t: 'serif', b: [340, 1097, 606, 1133] },
        { id: 'orn3', t: 'orn', b: [358, 1179, 592, 1229] }
      ],
      swing: [
        { id: 'lanA', src: 's5-lanA', box: [721, 155, 810, 432], pivot: [763, 168], amp: 1.4, period: 4.0, phase: 0.0,
          glows: [[764, 330, 46]], halo: { x: 764, y: 330, r: 110, i: 0.35 } },
        { id: 'lanB', src: 's5-lanB', box: [804, 287, 910, 619], pivot: [855, 300], amp: 1.4, period: 4.6, phase: 1.9,
          glows: [[857, 492, 50]], halo: { x: 857, y: 492, r: 120, i: 0.35 } }
      ],
      glows: [
        { x: 222, y: 1468, r: 50, i: 0.8, k: 'lantern' }, { x: 796, y: 1466, r: 46, i: 0.8, k: 'lantern' },
        { x: 164, y: 1494, r: 30, i: 0.9, k: 'candle' }, { x: 298, y: 1466, r: 32, i: 0.9, k: 'candle' },
        { x: 726, y: 1492, r: 30, i: 0.9, k: 'candle' }, { x: 847, y: 1478, r: 32, i: 0.9, k: 'candle' }
      ],
      sway: [
        { id: 'curtain', mode: 'skew', r: 0.25, d: 7.2, dl: 0, f: 16, o: [60, 0],
          poly: [[0, 300], [128, 300], [150, 560], [120, 760], [70, 930], [0, 960]] },
        { id: 'garland', r: 0.4, d: 6, dl: -1.2, f: 18, o: [380, 0],
          poly: [[96, 0], [650, 0], [650, 90], [560, 170], [440, 236], [330, 320], [226, 420], [196, 560], [180, 650], [118, 650], [96, 420], [100, 260]] },
        { id: 'urnL', r: 0.5, d: 5.4, dl: -2, f: 16, o: [110, 1380],
          poly: [[0, 950], [196, 950], [204, 1088], [290, 1150], [300, 1258], [350, 1300], [362, 1404], [0, 1404]] },
        { id: 'urnR', r: -0.5, d: 5.9, dl: -0.4, f: 16, o: [870, 1240],
          poly: [[800, 914], [941, 914], [941, 1352], [650, 1352], [662, 1246], [748, 1110], [774, 1092]] }
      ],
      particles: { petals: 9, column: [200, 760] },
      button: { x: 470, y: 1259, w: 360, h: 50, href: 'walima', style: 'sage' },
      hotspots: [
        { b: [213, 1022, 745, 1080], href: 'walima', label: 'Open Walima venue Lokhandwala Garden in Maps' },
        { b: [330, 1088, 616, 1142], href: 'walima', label: 'Open Andheri West venue in Maps' }
      ],
      monogram: { x: 470, y: 1488 },
      fadeTop: '#b4956b'
    },

    /* ------------------------------------------------------------------ dua */
    {
      id: 'dua', w: 941, h: 1672,
      webp: 'assets/derived/sdua-plate.webp', png: 'assets/derived/sdua-plate.png', bg: 'assets/derived/bg-dua.jpg',
      title: 'A Dua for the couple',
      alt: 'Monogram ف. A beautiful Dua for our lovely couple. بَارَكَ ٱللَّٰهُ لَكَ وَبَارَكَ عَلَيْكَ وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ — May Allah bless for you (your spouse) and bless you. And may He unite both of you in goodness.',
      text: [
        { id: 'fa', t: 'arabic', b: [434, 192, 507, 340], glyph: { src: 'glyph-dua-fa', b: [426, 184, 515, 348] } },
        { id: 's1', t: 'script', b: [201, 375, 739, 441] },
        { id: 's2', t: 'script', b: [332, 448, 611, 508] },
        { id: 'orn1', t: 'orn', b: [300, 533, 637, 574] },
        { id: 'ar1', t: 'arabic', b: [193, 584, 748, 671], glyph: { src: 'glyph-dua-ar1', b: [185, 576, 756, 679] } },
        { id: 'ar2', t: 'arabic', b: [249, 687, 692, 794], glyph: { src: 'glyph-dua-ar2', b: [241, 679, 700, 802] } },
        { id: 'orn2', t: 'orn', b: [294, 811, 646, 852] },
        { id: 't1', t: 'serif', b: [167, 875, 775, 913] },
        { id: 't2', t: 'serif', b: [159, 923, 782, 961] },
        { id: 't3', t: 'serif', b: [399, 971, 537, 1009] },
        { id: 'orn3', t: 'orn', b: [441, 1030, 499, 1072] }
      ],
      swing: [
        { id: 'lan', src: 'sdua-lan', box: [782, 165, 886, 507], pivot: [833, 178], amp: 1.8, period: 4.3, phase: 0.6,
          glows: [[835, 405, 52]], halo: { x: 835, y: 405, r: 120, i: 0.32 } }
      ],
      glows: [],
      sway: [
        { id: 'topL', r: 0.5, d: 6, dl: 0, f: 20, o: [200, 0],
          poly: [[0, 0], [430, 0], [420, 120], [380, 210], [320, 330], [190, 362], [148, 460], [138, 632], [48, 632], [0, 600]] },
        { id: 'topR', r: -0.45, d: 5.6, dl: -2.2, f: 18, o: [900, 0],
          poly: [[600, 0], [941, 0], [941, 640], [884, 640], [858, 300], [852, 116], [800, 102], [700, 108], [600, 60]] },
        { id: 'urnL', r: 0.5, d: 5.2, dl: -1, f: 16, o: [76, 1222],
          poly: [[0, 928], [118, 928], [138, 1000], [250, 1080], [262, 1336], [0, 1336]] },
        { id: 'urnR', r: -0.5, d: 5.7, dl: -2.8, f: 16, o: [866, 1222],
          poly: [[808, 928], [941, 928], [941, 1336], [700, 1336], [716, 1120], [790, 1060]] },
        { id: 'botL', r: 0.4, d: 4.8, dl: -1.5, f: 16, o: [60, 1672],
          poly: [[0, 1350], [168, 1350], [178, 1440], [120, 1540], [236, 1630], [240, 1672], [0, 1672]] },
        { id: 'botR', r: -0.4, d: 5.1, dl: -0.3, f: 16, o: [880, 1672],
          poly: [[941, 1350], [776, 1350], [764, 1440], [822, 1540], [704, 1630], [700, 1672], [941, 1672]] }
      ],
      fountain: 'fdua',
      particles: { petals: 8, column: [160, 780], pool: { cx: 470, cy: 1488, rx: 300, ry: 30 } },
      monogram: { x: 470, y: 1548, w: 0.2 }
    },

    /* ------------------------------------------------------------------ closing */
    {
      id: 'closing', w: 941, h: 1672,
      webp: 'assets/derived/sclosing-moved.webp', png: 'assets/derived/sclosing-moved.png', bg: 'assets/derived/bg-closing.jpg',
      title: 'Until We Celebrate',
      alt: 'Until We Celebrate. Your presence and blessings are the most precious gifts we could ask for. As we begin this beautiful new chapter, we look forward to being surrounded by your love, warmth, and heartfelt wishes. Regards, Khan Family & Friends.',
      // the wording + card sit 78px higher than in assets/closing.png (tools/move_block.py) to make
      // room for the countdown above the fountain
      text: [
        { id: 'until', t: 'serif', b: [205, 388, 742, 414] },
        { id: 'orn1', t: 'orn', b: [280, 444, 660, 488] },
        { id: 'p1', t: 'serif', b: [181, 523, 760, 609] },
        { id: 'p2a', t: 'serif', b: [171, 641, 771, 677] },
        { id: 'p2b', t: 'serif', b: [144, 685, 790, 721] },
        { id: 'p2c', t: 'serif', b: [342, 729, 599, 764] },
        { id: 'orn2', t: 'orn', b: [280, 795, 660, 839] },
        { id: 'card', t: 'border', b: [176, 869, 766, 1035] },
        { id: 'regards', t: 'serif', b: [388, 899, 561, 919] },
        { id: 'khan', t: 'script', b: [203, 939, 735, 1010] }
      ],
      swing: [
        { id: 'lan', src: 'sclosing-lan', box: [788, 127, 891, 502], pivot: [836, 140], amp: 1.8, period: 4.5, phase: 2.2,
          glows: [[838, 400, 52]], halo: { x: 838, y: 400, r: 120, i: 0.32 } }
      ],
      glows: [],
      // countdown to the Nikah (26 Dec 2026, after Maghrib, Mumbai), between the card and the fountain
      countdown: { b: [196, 1046, 745, 1140], to: '2026-12-26T18:00:00+05:30' },
      sweeps: [
        { id: 'card', kind: 'card', b: [177, 870, 765, 1034], radius: 25, every: 9, dur: 1.8, blend: 'screen', alpha: 0.5, after: 'khan' }
      ],
      sway: [
        { id: 'topL', r: 0.5, d: 6, dl: 0, f: 20, o: [200, 0],
          poly: [[0, 0], [440, 0], [430, 120], [380, 220], [300, 330], [180, 380], [130, 470], [124, 600], [40, 600], [0, 560]] },
        { id: 'topR', r: -0.45, d: 5.6, dl: -2.2, f: 18, o: [900, 0],
          poly: [[600, 0], [941, 0], [941, 620], [886, 620], [862, 300], [856, 70], [800, 60], [700, 70], [600, 50]] },
        { id: 'urnL', r: 0.5, d: 5.2, dl: -1, f: 16, o: [76, 1236],
          poly: [[0, 930], [130, 930], [150, 1000], [162, 1122], [250, 1132], [262, 1340], [0, 1340]] },
        { id: 'urnR', r: -0.5, d: 5.7, dl: -2.8, f: 16, o: [866, 1236],
          poly: [[872, 930], [941, 930], [941, 1340], [700, 1340], [720, 1132], [782, 1124], [852, 1060]] },
        { id: 'botL', r: 0.4, d: 4.8, dl: -1.5, f: 16, o: [60, 1672],
          poly: [[0, 1360], [168, 1360], [178, 1450], [120, 1550], [236, 1636], [240, 1672], [0, 1672]] },
        { id: 'botR', r: -0.4, d: 5.1, dl: -0.3, f: 16, o: [880, 1672],
          poly: [[941, 1360], [776, 1360], [764, 1450], [822, 1550], [704, 1636], [700, 1672], [941, 1672]] }
      ],
      fountain: 'fclosing',
      particles: { petals: 8, column: [150, 790], pool: { cx: 470, cy: 1502, rx: 300, ry: 30 } },
      monogram: { x: 470, y: 1645 }
    }
  ],

  /* ------------------------------------------------------------------ fountains (js/water.js) */
  fountains: {
    // rect: canvas area (matches the masks written by tools/prepare.py)
    // emit: rim lips [x0,y0,x1,y1, vxMin, vxMax, landY, rate/s, 'bowl'|'pool']
    // jet : finial [x, y, landY]
    // rip : pool ellipse for ripples [cx, cy, rx, ry]
    f3: {
      scene: '3', rect: [0, 1120, 470, 1600],
      emit: [
        [52, 1212, 80, 1215, 6, 30, 1258, 26, 'bowl'],
        [118, 1268, 208, 1262, 4, 34, 1488, 64, 'pool'],
        [196, 1262, 212, 1258, 14, 46, 1496, 18, 'pool']
      ],
      jet: [24, 1150, 1196],
      rip: [190, 1500, 210, 34]
    },
    fdua: {
      scene: 'dua', rect: [130, 1110, 810, 1560],
      emit: [
        [398, 1186, 422, 1190, -40, -8, 1272, 22, 'bowl'],
        [510, 1190, 532, 1186, 8, 40, 1272, 22, 'bowl'],
        [426, 1194, 506, 1194, -6, 6, 1268, 22, 'bowl'],
        [318, 1282, 350, 1290, -34, -6, 1478, 40, 'pool'],
        [584, 1290, 614, 1282, 6, 34, 1478, 40, 'pool'],
        [352, 1294, 580, 1294, -5, 5, 1470, 26, 'pool']
      ],
      jet: [463, 1134, 1182],
      rip: [470, 1488, 300, 34]
    },
    fclosing: {
      scene: 'closing', rect: [130, 1130, 810, 1580],
      emit: [
        [400, 1200, 424, 1204, -40, -8, 1290, 22, 'bowl'],
        [510, 1204, 532, 1200, 8, 40, 1290, 22, 'bowl'],
        [428, 1208, 506, 1208, -6, 6, 1286, 22, 'bowl'],
        [320, 1298, 352, 1306, -34, -6, 1494, 40, 'pool'],
        [584, 1306, 614, 1298, 6, 34, 1494, 40, 'pool'],
        [354, 1310, 580, 1310, -5, 5, 1486, 26, 'pool']
      ],
      jet: [463, 1152, 1198],
      rip: [470, 1504, 300, 34]
    }
  }
};
