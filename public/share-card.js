const cream = '#fff2e0';
const ink = '#2d0809';
const red = '#c9102b';
const wine = '#610d20';
const display = '"Sofia Sans Extra Condensed", Impact, sans-serif';
const body = '"Hanken Grotesk", Arial, sans-serif';

const loadImage = (path) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => resolve(null);
  image.src = path;
});

const mascotImage = loadImage('/assets/jammie-wink.svg');
const wordmarkImage = loadImage('/assets/jammie-wordmark.svg');

export async function renderShareCard(canvas, result, friendUrl, format = 'feed') {
  const [mascot, mark] = await Promise.all([
    mascotImage,
    wordmarkImage,
    document.fonts.load(`900 1em ${display}`),
    document.fonts.load(`700 1em ${body}`),
  ]);
  const story = format === 'story';
  canvas.width = 1080;
  canvas.height = story ? 1920 : 1350;
  const context = canvas.getContext('2d');
  const top = story ? 260 : 56;
  const bottom = canvas.height - top;
  const rankTop = top + 419;
  const footer = rankTop + (story ? 552 : 430);

  function text(value, x, center, size, family = body, color = ink, width = 856, minSize = size) {
    const weight = family === display ? 900 : 700;
    context.font = `${weight} ${size}px ${family}`;
    const actual = Math.max(minSize, Math.min(size, Math.floor(size * width / context.measureText(value).width)));
    context.font = `${weight} ${actual}px ${family}`;
    if (context.measureText(value).width > width) {
      const letters = Array.from(value);
      while (letters.length && context.measureText(letters.join('') + '…').width > width) letters.pop();
      value = letters.join('') + '…';
    }
    context.fillStyle = color;
    context.textBaseline = 'middle';
    context.fillText(value, x, center);
  }

  function block(x, y, width, height, color, radius = 0) {
    context.fillStyle = color;
    if (!radius) {
      context.fillRect(x, y, width, height);
      return;
    }
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.fill();
  }

  block(0, 0, 1080, canvas.height, wine);
  context.strokeStyle = '#fff2e01a';
  context.lineWidth = 3;
  for (let x = -canvas.height; x < 1080; x += 92) {
    context.beginPath();
    context.moveTo(x, canvas.height);
    context.lineTo(x + canvas.height, 0);
    context.stroke();
  }
  block(64, top, 952, bottom - top, cream, 32);

  text('BRAND STANDINGS', 112, top + 82, 42, display);
  text('MADE WITH', mark ? 762 : 743, top + 82, 25, body, ink);
  if (mark) context.drawImage(mark, 885, top + 32, 86, 84);
  else text('Jammie', 872, top + 82, 28, body, red);
  block(112, top + 137, 856, 2, '#d9b7a5');

  const brand = result.brand.trim();
  context.font = `900 86px ${display}`;
  if (context.measureText(brand).width > 856) {
    const letters = Array.from(brand);
    const middle = Math.ceil(letters.length / 2);
    let breakAt = middle;
    for (let offset = 0; offset < middle / 3; offset++) {
      const found = [middle - offset, middle + offset].find(index => /[\s.\-]/u.test(letters[index - 1] || ''));
      if (found !== undefined) {
        breakAt = found;
        break;
      }
    }
    const lines = [letters.slice(0, breakAt).join('').trim(), letters.slice(breakAt).join('').trim()];
    context.font = `900 98px ${display}`;
    const widest = Math.max(...lines.map(line => context.measureText(line).width));
    const size = Math.max(46, Math.min(98, Math.floor(98 * 856 / widest)));
    text(lines[0], 112, top + 252 - size * .40, size, display, ink);
    text(lines[1], 112, top + 252 + size * .53, size, display, ink);
  } else {
    text(brand, 112, top + 252, 139, display, ink, 856, 86);
  }
  text(result.sector, 112, top + 367, 39, body, ink, 566, 27);
  block(740, top + 339, 228, 54, '#edcbb9', 27);
  text('SAMPLE RANK', 770, top + 368, 27, body);

  block(64, rankTop, 952, footer - rankTop, red);
  context.save();
  context.beginPath();
  context.rect(64, rankTop, 952, footer - rankTop);
  context.clip();
  context.fillStyle = '#ad1228';
  context.beginPath();
  context.moveTo(982, rankTop);
  context.lineTo(1080, rankTop);
  context.lineTo(1080, footer);
  context.lineTo(525, footer);
  context.closePath();
  context.fill();
  context.strokeStyle = '#fff2e038';
  context.lineWidth = 3;
  for (let stripe = 0; stripe < 3; stripe++) {
    context.beginPath();
    context.moveTo(540 + 54 * stripe, footer);
    context.lineTo(999 + 54 * stripe, rankTop);
    context.stroke();
  }
  context.restore();

  text(`#${result.rank}`, 106, rankTop + (footer - rankTop) * .48, story ? 405 : 338, display, cream, 516, 210);
  text(`SAMPLE SCORE  ${result.score}/100`, 118, footer - 49, 31, body, cream);
  if (mascot) {
    const height = story ? 348 : 300;
    const width = height * 156 / 180;
    context.drawImage(mascot, 788 - width / 2, (rankTop + footer - height) / 2, width, height);
  }

  context.setLineDash([6, 11]);
  context.strokeStyle = '#b37d72';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(86, footer + 16);
  context.lineTo(994, footer + 16);
  context.stroke();
  context.setLineDash([]);
  for (const x of [64, 1016]) {
    context.fillStyle = wine;
    context.beginPath();
    context.arc(x, footer + 16, 21, 0, Math.PI * 2);
    context.fill();
  }

  text('Where does your brand land?', 112, footer + 105, 76, display);
  block(112, footer + 163, 856, 76, '#f2d9c4', 12);
  text(`${friendUrl.host}${friendUrl.pathname}${friendUrl.search}`, 137, footer + 204, 34, body, ink, 806, 24);
  text('Illustrative leaderboard · sample scores only', 112, footer + 303, 27, body, '#773e37');
  return canvas.toDataURL('image/png');
}
