// Hand-pixeled sprites and a seeded, layered valley. All coordinates in scene pixels.
const layers = new Map();

function drawingTools(ctx, night) {
  const R = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const px = (x, y, c) => R(x, y, 1, 1, c);
  const choose = (a, b) => (night ? b : a);
  return { R, px, choose };
}

// Build a detached background once for each of the two scenes in day and night.
// The cache never holds a mounted component, animation timer or on-screen canvas.
function makeLayer(night, setting) {
  const canvas = document.createElement("canvas");
  const W = 640,
    H = 270;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  let seed = 201;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { R, px, choose } = drawingTools(ctx, night);
  function ellipse(x, y, w, h, c) {
    for (let i = -h; i <= h; i++) {
      const dx = Math.round(w * Math.sqrt(1 - (i * i) / (h * h)));
      R(x - dx, y + i, dx * 2 + 1, 1, c);
    }
  }
  const gradient = (x, y, x2, y2, ...colors) => {
    let g = ctx.createLinearGradient(x, y, x2, y2);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  };
  const noise = Array.from({ length: 2000 }, () => rnd() * 2 - 1);
  function wave(x, k, o = 0) {
    let q = (x + o) / k,
      b = Math.floor(q);
    return noise[b + 500] * (1 - q + b) + noise[b + 501] * (q - b);
  }
  const terrain = (x, d) =>
    wave(x, 27, d) * 6 +
    wave(x, 11, d) * 3 +
    wave(x, 4, d) * 1.3 +
    wave(x, 1, d) * 0.65;
  function curve(x, pairs) {
    for (let i = 1; i < pairs.length; i++) {
      let [u, v] = pairs[i],
        [a, b] = pairs[i - 1];
      if (x <= u) return b + ((x - a) * (v - b)) / (u - a);
    }
    return pairs.at(-1)[1];
  }
  R(
    0,
    0,
    W,
    H,
    night
      ? gradient(0, 0, 0, 215, "#0c1731", "#273b6b", "#615c98", "#ff977e")
      : gradient(0, 0, 0, 192, "#9edcff", "#d0f1ff", "#fff6d7", "#ffebae"),
  );
  const sx = 421,
    sy = 78;
  let glow = ctx.createRadialGradient(sx, sy, 16, sx, sy, 70);
  glow.addColorStop(0, choose("#ffeb9fde", "#8ab2ff66"));
  glow.addColorStop(1, "#ffffed00");
  R(sx - 74, sy - 74, 150, 150, glow);
  if (night)
    for (let i = 0; i < 175; i++) {
      let x = rnd() * W,
        y = rnd() * 120;
      px(x, y, "#b7deff");
      if (i % 18 === 0) {
        R(x - 1, y, 3, 1, "#ceddff");
        R(x, y - 1, 1, 3, "#ffe8a1");
      }
    }
  ellipse(sx, sy, 22, 22, choose("#fffef0", "#fff8d4"));
  if (night) {
    ellipse(sx - 7, sy + 10, 3, 2, "#f5d8b0");
    ellipse(sx - 11, sy + 6, 1, 1, "#eed0a4");
  }
  function cloud(x, y, s) {
    const back = choose("#cfeaff", "#475a8c"),
      mid = choose("#fff4d9", "#7f78a5"),
      top = choose("#fffef4", "#9c8fb2");
    let lumps = [
      [0, 1, 10],
      [12, -4, 9],
      [22, -3, 10],
      [35, -11, 15],
      [46, -14, 18],
      [57, -10, 15],
      [67, -6, 11],
      [79, -4, 8],
      [88, 0, 7],
    ];
    for (let [dy, c] of [
      [0, mid],
      [-2, top],
    ])
      for (let [dx, oy, r] of lumps) {
        let wide = Math.floor(r * s);
        if (wide > 0)
          ellipse(
            x + dx * s,
            y + (oy + dy) * s,
            wide,
            Math.ceil(wide * 0.84),
            c,
          );
      }
    R(x - 10 * s, y, 105 * s, 5 * s, mid);
    for (let i = 0; i < 24; i++)
      R(
        x + (rnd() * 115 - 15) * s,
        y + (rnd() * 10 - 3) * s,
        (4 + rnd() * 24) * s,
        1 + rnd(),
        i % 4 ? top : back,
      );
  }
  cloud(520, 66, 1.56);
  cloud(465, 80, 0.5);
  cloud(288, 95, 0.87);
  cloud(603, 24, 0.37);
  cloud(342, 47, 0.36);
  cloud(35, 124, 0.94);
  cloud(-17, 57, 0.6);
  for (let i = 0; i < 62; i++)
    R(
      rnd() * W,
      73 + rnd() * 46,
      3 + rnd() * 32,
      1,
      choose("#fffef59c", "#d6a8cf33"),
    );
  const mountain = (pts, pal, d, snow) => {
    for (let x = 0; x < W; x++) {
      const y = Math.floor(curve(x, pts) + terrain(x, d) * 0.68);
      R(x, y, 1, H, pal[0]);
      const slope = curve(x + 4, pts) - curve(x, pts);
      let deep = (slope < 0 ? 18 : 5) + terrain(x, d + 28) * 2;
      for (let k = 0; k < 42; k++) {
        if (k < deep && wave(x + k * 0.56, 4, d) > 0.025 * k - 0.95)
          px(x, y + k, pal[1]);
        if (
          snow &&
          y + k < snow + terrain(x + k * 0.4, d + 30) * 1.4 + k * 0.09 &&
          wave(x + k * 0.5, 3, d + 2) > k * 0.028 - 0.98
        )
          px(x, y + k, slope < 0 ? pal[2] : pal[3]);
      }
    }
  };
  mountain(
    [
      [0, 98],
      [100, 137],
      [260, 163],
      [335, 117],
      [357, 125],
      [400, 103],
      [428, 131],
      [471, 88],
      [485, 97],
      [506, 78],
      [540, 117],
      [586, 71],
      [648, 122],
    ],
    night
      ? ["#514f86", "#8074a2", "#f4b7b2", "#ac90b1"]
      : ["#8eb9cb", "#b0d2df", "#fffce5", "#dfe7de"],
    25,
    101,
  );
  mountain(
    [
      [0, 121],
      [84, 152],
      [252, 170],
      [342, 125],
      [380, 140],
      [418, 126],
      [435, 145],
      [495, 112],
      [519, 126],
      [570, 105],
      [640, 86],
    ],
    night ? ["#373f71", "#5c5c92"] : ["#80b1be", "#92c9cf"],
    92,
  );
  function pine(x, y, h, colors) {
    h = Math.round(h);
    x = Math.round(x);
    y = Math.round(y);
    R(x - Math.floor(h / 35), y - h, 1 + 2 * Math.floor(h / 35), h, colors[0]);
    for (let j = 2; j < h * 0.91; j++) {
      let a = Math.round(
        j *
          0.215 *
          (1 - ((j % Math.ceil(h * 0.157)) / Math.ceil(h * 0.157)) * 0.43) +
          rnd() * h * 0.023,
      );
      let b = Math.round(a * (0.75 + rnd() * 0.45));
      R(x - a, y - h + j, a + b + 1, 1, colors[0]);
      if (colors[1])
        R(x - a, y - h + j, Math.round(a * (0.18 + rnd() * 0.9)), 1, colors[1]);
      if (j % 2 === 0) {
        px(x + b + 1, y - h + j + 1, colors[0]);
        px(x - a - 1, y - h + j + 1, colors[1] || colors[0]);
      }
    }
  }
  function hill(points, colors, n, d, trees = 1) {
    for (let x = 0; x < W; x++) {
      let y = curve(x, points) + terrain(x, d) * 0.5;
      R(x, y, 1, H, colors[0]);
      if (rnd() < 0.55 * trees) pine(x, y + 2, 3 + rnd() * n, colors);
    }
  }
  hill(
    [
      [0, 132],
      [120, 165],
      [260, 191],
      [330, 147],
      [357, 152],
      [397, 163],
      [437, 148],
      [490, 139],
      [562, 116],
      [644, 126],
    ],
    night ? ["#323b66", "#4e4c78"] : ["#66a59f", "#78b4ad"],
    8,
    5,
  );
  // Distant water with stepped banks, sand and horizontal glints.
  R(
    0,
    166,
    W,
    108,
    night
      ? gradient(0, 166, 0, 255, "#d190a8", "#4c77a2", "#28456a")
      : gradient(0, 166, 0, 260, "#fff5bd", "#7adad5", "#43a6b4"),
  );
  for (let i = 0; i < 520; i++) {
    let y = 166 + rnd() * 94,
      x = 285 + rnd() * 210;
    R(
      x,
      y,
      1 + rnd() * 10,
      1,
      Math.abs(x - sx) < 17 * rnd()
        ? "#fffad4"
        : choose("#fffac87c", "#ebc4de5e"),
    );
  }
  function shore(pts, pal, d, tree) {
    for (let x = 0; x < W; x++) {
      let top = Math.round(curve(x, pts) + terrain(x, d) * 0.52),
        base = Math.floor(
          curve(
            x,
            pts.map(([x, , b]) => [x, b]),
          ) +
            wave(x, 7, d) * 1.8,
        );
      if (top >= base) continue;
      R(x, top, 1, base - top, pal[0]);
      R(x, base, 1, 2, pal[1]);
      R(x, base + 2, 1, 1, choose("#ebf3ae", "#a69ac0"));
      if (rnd() < 0.6)
        pine(x, top + 3, Math.min(base - top, 3 + rnd() * tree), [
          pal[0],
          pal[2],
        ]);
      for (let j = 0; j < 4; j++) {
        let y = top + rnd() * (base - top);
        if (rnd() < 0.5) R(x, y, 2, 1, pal[2]);
      }
    }
  }
  const bank = night
    ? ["#263159", "#62557b", "#354577"]
    : ["#439584", "#85bc75", "#59ab8d"];
  shore(
    [
      [0, 117, 205],
      [308, 157, 187],
      [351, 166, 180],
      [398, 173, 173],
      [650, 260, 168],
    ],
    bank,
    22,
    16,
  );
  shore(
    [
      [0, 245, 166],
      [415, 182, 180],
      [456, 161, 185],
      [530, 130, 190],
      [650, 115, 200],
    ],
    bank,
    11,
    24,
  );
  shore(
    [
      [0, 150, 242],
      [260, 202, 217],
      [335, 186, 197],
      [376, 192, 192],
      [640, 269, 166],
    ],
    night
      ? ["#202d53", "#525480", "#314372"]
      : ["#308474", "#81c16b", "#459972"],
    44,
    19,
  );
  hill(
    [
      [0, 147],
      [50, 178],
      [170, 239],
      [285, 230],
      [361, 241],
      [414, 219],
      [463, 191],
      [525, 174],
      [595, 153],
      [641, 141],
    ],
    night ? ["#162844", "#233860"] : ["#206a5f", "#2b826d"],
    27,
    46,
  );
  // Fade atmospheric layers into the negative space behind the copy.
  R(
    0,
    0,
    W,
    H,
    night
      ? gradient(
          135,
          0,
          400,
          0,
          "#0d1729",
          "#111e34f6",
          "#122543b9",
          "#18294000",
        )
      : gradient(
          128,
          0,
          387,
          0,
          "#f4fbff",
          "#f3fbfff4",
          "#eaf8ffcf",
          "#e2f6ff00",
        ),
  );
  if (!night) {
    R(0, 0, W, 55, gradient(0, 0, 0, 55, "#f5fbff99", "#f7fdff00"));
  }
  const close = night ? ["#0c1c34", "#192c4d"] : ["#084c43", "#126659"];
  for (const [x, y, h] of [
    [376, 250, 43],
    [399, 235, 39],
    [421, 223, 53],
    [435, 224, 32],
    [566, 219, 72],
    [581, 210, 100],
    [594, 199, 72],
    [613, 212, 135],
    [636, 214, 178],
    [6, 255, 93],
    [23, 260, 64],
    [40, 269, 52],
    [64, 276, 42],
    [91, 287, 45],
    [337, 283, 47],
  ])
    pine(x, y, h, close);
  const line = (x) =>
    curve(x, [
      [0, 245],
      [120, 278],
      [177, 261],
      [232, 252],
      [285, 255],
      [310, 263],
      [434, 218],
      [541, 217],
      [640, 184],
    ]);
  for (let x = 0; x < W; x++)
    R(x, line(x) + terrain(x, 15) * 0.52, 1, 90, close[0]);
  for (let i = 0; i < 110; i++) {
    let x = rnd() * W,
      y = line(x);
    pine(x, y + 10, 14 + rnd() * 32, close);
  }
  const grass = night
    ? ["#132738", "#1e4051", "#24645c", "#498364", "#8db272", "#d0e493"]
    : ["#113e36", "#176051", "#318655", "#65ab43", "#9ed346", "#d8ed75"];
  const rim = (x) =>
    curve(x, [
      [0, 224],
      [45, 241],
      [121, 254],
      [202, 265],
      [285, 261],
      [359, 245],
      [409, 224],
      [446, 209],
      [480, 204],
      [539, 203],
      [562, 199],
      [610, 200],
      [641, 192],
    ]) +
    terrain(x, 10) * 0.3;
  for (let x = 0; x < W; x++) {
    let y = Math.round(rim(x));
    R(x, y, 1, H, grass[0]);
    for (let j = 0; j < 62; j++) {
      const v = j + terrain(x + j * 0.86, 64) * 1.55 + wave(x - j, 0.9, 18) * 2;
      let k = v < 4 ? 5 : v < 9 ? 4 : v < 16 ? 3 : v < 29 ? 2 : v < 38 ? 1 : 0;
      px(x, y + j, grass[k]);
    }
    if (rnd() < 0.8)
      R(x, y - rnd() * 3, 1, 2 + rnd() * 3, grass[rnd() < 0.3 ? 5 : 4]);
  }
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * W,
      y = rim(x) + rnd() * 63,
      k = Math.min(
        4,
        Math.max(0, Math.round(4 - (y - rim(x)) / 10 + rnd() * 1.6 - 1)),
      );
    const color = grass[k];
    R(x, y, 1 + rnd() * 3, 1, color);
    px(x - 1, y - 1, color);
    if (rnd() < 0.34) px(x + 2, y - 1, color);
  }
  for (let j = 0; j < 115; j++) {
    const x = rnd() * W,
      y = rim(x) + rnd() * 42;
    if (y > 266 || (x > 443 && x < 537)) continue;
    const size = 1 + Math.floor(rnd() * 1.3),
      c = ["#ffe381", "#fffdeb", "#ffaa4e", "#ffffff"][j % 4];
    R(x, y - 3, 1, 5, grass[3]);
    R(x - 1, y, 3, 1, grass[4]);
    R(x - size, y - 3, size * 2 + 1, 1, c);
    R(x, y - 3 - size, 1, size * 2 + 1, c);
    px(x, y - 3, "#ffcb3a");
  }
  const ink = "#102c33",
    white = choose("#fffdf0", "#dbeafe"),
    shade = choose("#d8e9db", "#8daac9"),
    mid = choose("#f4f1da", "#b0cde0");
  // Trail marker with a hand-stitched </> pennant.
  if (setting === "home") {
    const flag = 552,
      base = 201;
    R(flag - 1, 99, 4, base - 99, ink);
    R(flag, 100, 1, 99, "#fbd991");
    R(flag + 1, 101, 1, 97, "#a9673d");
    ellipse(flag + 0.5, 98, 3, 3, ink);
    ellipse(flag, 97, 2, 2, "#ffc34b");
    for (let x = 0; x < 42; x++) {
      let y = 101 + Math.round(Math.sin(x / 6) * 2 + x * 0.08);
      const t = x > 34 ? Math.floor((x - 34) * 1.2) : 0;
      R(flag + 3 + x, y + t, 1, 23 - 2 * t, "#c34e24");
      R(
        flag + 3 + x,
        y + t,
        1,
        21 - 2 * t,
        x > 22 && x < 29 ? "#ed6626" : "#ff7826",
      );
      px(flag + 3 + x, y + t, "#ffb22c");
    }
    for (let i = 0; i < 5; i++) {
      R(flag + 15 - i, 108 + i, 2, 2, "white");
      R(flag + 11 + i, 112 + i, 2, 2, "white");
      R(flag + 25 + i, 108 + i, 2, 2, "white");
      R(flag + 29 - i, 112 + i, 2, 2, "white");
    }
    for (let i = 0; i < 12; i++)
      R(flag + 22 - Math.floor(i * 0.4), 107 + i, 2, 1, "white");
    for (let i = 0; i < 20; i++)
      R(
        flag - 7 + rnd() * 16,
        base - rnd() * 3,
        2,
        3 + rnd() * 4,
        grass[3 + (i % 3)],
      );
    // A sleepy cat with a scarf and a laptop. Polygons scan-converted onto the same pixel grid.
    function poly(points, color) {
      const ys = points.map((p) => p[1]);
      for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
        let xs = [];
        for (let i = 0; i < points.length; i++) {
          let [x1, y1] = points[i],
            [x2, y2] = points[(i + 1) % points.length];
          if (y >= Math.min(y1, y2) && y < Math.max(y1, y2))
            xs.push(Math.round(x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i += 2)
          R(xs[i], y, xs[i + 1] - xs[i] + 1, 1, color);
      }
    }
    ctx.save();
    ctx.translate(490, 208);
    const oval = (x, y, w, h, c) => ellipse(x, y, w, h, c);
    oval(1, 2, 49, 4, "#102e3590");
    for (const [w, c] of [
      [6, ink],
      [4, shade],
      [3, white],
    ])
      for (let i = 0; i < 25; i++)
        oval(
          18 + i,
          -5 + Math.round(Math.sin(i / 6.3) * 3) - Math.max(0, i - 21),
          w,
          w,
          c,
        );
    oval(6, -13, 20, 16, ink);
    oval(6, -13, 18, 14, shade);
    oval(4, -16, 17, 13, white);
    oval(14, -4, 10, 7, ink);
    oval(14, -4, 8, 5, mid);
    oval(13, -5, 7, 4, white);
    R(3, -9, 10, 6, white);
    const scarf = [
      [-10, -31],
      [19, -32],
      [30, -29],
      [36, -30],
      [45, -35],
      [51, -34],
      [47, -30],
      [50, -27],
      [41, -26],
      [35, -22],
      [26, -22],
      [18, -24],
      [13, -20],
      [-9, -22],
    ];
    poly(scarf, ink);
    poly(
      [
        [8, -29],
        [20, -30],
        [30, -27],
        [37, -28],
        [45, -33],
        [48, -33],
        [44, -29],
        [46, -28],
        [40, -28],
        [34, -24],
        [26, -24],
        [18, -26],
        [12, -22],
      ],
      "#fb6727",
    );
    R(-11, -31, 32, 10, ink);
    R(-10, -30, 29, 7, "#da4322");
    R(-11, -29, 29, 4, "#ff7727");
    R(-10, -26, 16, 2, "#ffae31");
    const head = [
      [-23, -62],
      [-20, -62],
      [-10, -54],
      [7, -54],
      [18, -63],
      [21, -63],
      [23, -43],
      [25, -39],
      [25, -34],
      [22, -30],
      [14, -27],
      [-13, -27],
      [-22, -30],
      [-25, -34],
      [-25, -40],
      [-23, -44],
    ];
    poly(head, ink);
    poly(
      [
        [-21, -59],
        [-11, -52],
        [8, -52],
        [19, -60],
        [21, -42],
        [23, -38],
        [23, -34],
        [20, -31],
        [12, -29],
        [-12, -29],
        [-21, -32],
        [-23, -35],
        [-23, -40],
        [-21, -44],
      ],
      shade,
    );
    poly(
      [
        [-21, -59],
        [-11, -52],
        [8, -52],
        [19, -60],
        [19, -43],
        [21, -39],
        [21, -35],
        [15, -32],
        [-14, -31],
        [-21, -33],
        [-23, -35],
        [-23, -40],
        [-21, -44],
      ],
      white,
    );
    poly(
      [
        [-19, -55],
        [-13, -50],
        [-19, -48],
      ],
      "#f3a388",
    );
    poly(
      [
        [12, -50],
        [17, -55],
        [17, -48],
      ],
      "#efa58b",
    );
    R(-17, -43, 3, 6, ink);
    R(0, -43, 3, 6, ink);
    R(-20, -36, 5, 2, "#ffac93");
    R(3, -36, 5, 2, "#ffac93");
    R(-10, -39, 3, 2, ink);
    R(-9, -37, 1, 1, ink);
    px(-10, -36, ink);
    px(-8, -36, ink);
    R(12, -39, 5, 1, ink);
    R(13, -36, 6, 1, ink);
    R(-28, -38, 5, 1, ink);
    R(-27, -35, 4, 1, ink);
    oval(0, -9, 6, 6, ink);
    oval(0, -9, 4, 4, white);
    R(-33, -3, 43, 6, ink);
    R(-31, -2, 39, 2, "#90aab4");
    poly(
      [
        [-43, -22],
        [-12, -22],
        [-5, -2],
        [-36, -2],
      ],
      ink,
    );
    poly(
      [
        [-41, -20],
        [-14, -20],
        [-8, -3],
        [-34, -3],
      ],
      "#4b626f",
    );
    R(-40, -20, 27, 1, "#8babb5");
    R(-28, -13, 6, 4, "#def8dc");
    R(-27, -14, 1, 2, "#def8dc");
    R(-24, -14, 1, 2, "#def8dc");
    R(-27, -9, 4, 1, "#def8dc");
    ctx.restore();
  }
  // Slight grain in the meadow, a few low clumps of grass in silhouette.
  for (let i = 0; i < 148; i++) {
    let x = rnd() * W,
      y = rim(x) + 24 + rnd() * 48;
    for (let j = -2; j <= 2; j++) {
      let h = 3 + Math.floor(rnd() * 8);
      for (let k = 0; k < h; k++)
        R(x + (j * k) / 3, y - k, 1 + (k < h * 0.6), 1, grass[0]);
    }
  }
  const motes = Array.from({ length: 38 }, () => [
    rnd() * 270 + 363,
    120 + rnd() * 134,
    rnd() * 7,
  ]);
  return { scene: canvas, motes, ink, white };
}

export function valley(canvas, night, still, setting) {
  const key = (setting === "home" ? "home" : "land") + (night ? "-night" : "-day");
  if (!layers.has(key)) layers.set(key, makeLayer(night, setting));
  const { scene, motes, ink, white } = layers.get(key);
  canvas.width = scene.width;
  canvas.height = scene.height;
  const ctx = canvas.getContext("2d");
  const { R, px, choose } = drawingTools(ctx, night);
  function frame(t) {
    ctx.drawImage(scene, 0, 0);
    for (let [x, y, b] of [
      [351, 78, 0],
      [364, 71, 1],
      [374, 85, 2],
      [498, 46, 3],
      [510, 39, 4],
    ]) {
      x += Math.sin(t * 0.28 + b) * 5;
      y += Math.cos(t * 0.46 + b) * 2;
      const col = choose("#34606a", "#e6eaff");
      R(x - 1, y, 3, 1, col);
      for (let j = 1; j < 4; j++) {
        const h = y - Math.round(j * (0.45 + 0.42 * Math.sin(t * 3 + b)));
        px(x - j, h, col);
        px(x + j, h, col);
      }
    }
    for (let [x, y, p] of motes) {
      let s = Math.sin(p + t * 0.99);
      if (s < 0.33) continue;
      const color = night ? "#faec8d" : "#ffffce";
      x += Math.sin(t * 0.34 + p) * 5;
      y += Math.cos(t * 0.62 + p) * 3;
      if (s > 0.985 && p > 4) {
        R(x - 1, y, 3, 1, color);
        R(x, y - 1, 1, 3, color);
      } else px(x, y, color);
    }
    if (setting === "home" && t % 5 > 4.8) {
      for (let x of [473, 490]) {
        R(x, 165, 3, 6, white);
        R(x, 168, 3, 1, ink);
      }
    }
    for (let j = 0; j < 7; j++)
      R(
        380 + j * 9 + Math.sin(t + j) * 6,
        169 + (j % 4) * 3,
        2 + Math.sin(t + j) * 2,
        1,
        "#fffbc9",
      );
  }
  frame(0);
  if (still || !("IntersectionObserver" in window)) return () => {};
  let timer;
  let visible = false;
  function update() {
    clearInterval(timer);
    if (visible && !document.hidden) {
      timer = setInterval(() => frame(performance.now() / 1000), canvas.clientWidth < 720 ? 160 : 100);
    }
  }
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", update);
  return () => {
    visible = false;
    clearInterval(timer);
    io.disconnect();
    document.removeEventListener("visibilitychange", update);
  };
}
