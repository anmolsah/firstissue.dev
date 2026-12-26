import { valley } from "../../utils/valley";

// The artwork is static. Leaves and pan/zoom live in the DOM, so the
// background only needs drawing on first display and theme changes.
export function drawOak(canvas, night) {
  const hills = document.createElement("canvas");
  valley(hills, night, true, "land");
  const ctx = canvas.getContext("2d");
  ctx.drawImage(hills, -110, -15);

  // Keep the shape and texture identical when switching themes.
  let seed = 194;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const greens = night
    ? ["#10203d", "#15314b", "#195260", "#257475", "#56aca0", "#a5e6c0"]
    : ["#143e39", "#155943", "#268252", "#51a756", "#92c955", "#d7e97d"];
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  rect(0, 214, 420, 5, greens[4]);
  rect(0, 219, 420, 11, greens[3]);
  rect(0, 230, 420, 25, greens[2]);
  for (let i = 0; i < 670; i++) {
    const x = random() * 420, y = random() * 40 + 213;
    rect(x, y, 1 + Math.floor(5 * random()), 1, greens[Math.floor(3 * random()) + 2]);
    if (i % 14 === 0) rect(x, y - 2, 2, 2, random() > 0.5 ? "#fce580" : "#fff8e8");
  }
  for (let i = -8; i <= 8; i++) {
    rect(112 + Math.abs(i) * 6, 231 + i, 196 - Math.abs(i) * 12, 1, greens[1]);
  }

  function branch(x, y, endX, endY, width) {
    for (let i = 0; i < 85; i++) {
      const t = i / 85, k = Math.round(width * (1 - t * 0.66));
      const a = x + (endX - x) * t - k, b = y + (endY - y) * t - k;
      rect(a, b, k * 2, k * 2, "#482f2b");
      rect(a + 2, b + 2, k * 2 - 4, k * 2 - 4, "#794531");
      rect(a + 3, b + 3, Math.floor(k * 0.48), k, "#b97140");
    }
  }
  branch(209, 211, 206, 100, 24);
  branch(210, 213, 150, 234, 13);
  branch(214, 214, 271, 234, 12);
  branch(194, 202, 97, 133, 12);
  branch(221, 193, 321, 116, 14);
  branch(210, 211, 204, 238, 10);

  function foliage(x, y, radius, shade) {
    for (let i = -radius; i <= radius; i += 2) {
      const dx = Math.floor(Math.sqrt(radius * radius - i * i) * 1.27);
      rect(x - dx, y + i, dx * 2, 2, greens[shade]);
    }
  }
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 125; i++) {
      const angle = random() * Math.PI * 2, distance = Math.sqrt(random());
      const radius = 14 + Math.floor(random() * 16);
      const x = 210 + 151 * Math.cos(angle) * distance;
      const y = 118 + 62 * Math.sin(angle) * distance - 10 * layer;
      foliage(x, y, radius, layer);
      foliage(x - 1, y - 4, radius - 2, layer + 1);
      if (layer === 2) {
        foliage(x - 6, y - 13, radius - 11, 4);
        for (let j = 0; j < 10; j++) {
          rect(x + random() * 32 - 17, y + random() * 17 - 21, 3, 2, greens[random() < 0.5 ? 5 : 3]);
        }
      }
    }
  }
  for (let i = 0; i < 27; i++) {
    const x = random() * 400 + 10, y = random() * 160 + 15;
    rect(x, y, 2, 4, "#ffdd86");
    rect(x - 1, y + 1, 4, 2, "#fff6c3");
  }
}
