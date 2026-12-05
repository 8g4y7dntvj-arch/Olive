const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");
const pauseButton = document.getElementById("pauseButton");
const overlayEyebrow = document.getElementById("overlayEyebrow");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const accountNameInput = document.getElementById("accountName");
const rankingList = document.getElementById("rankingList");

const W = canvas.width;
const H = canvas.height;
const brickColors = ["#c96f55", "#d99a68", "#9ea36b", "#729f91", "#6e91a1"];

let paddle;
let balls;
let bricks;
let drops;
let particles;
let score;
let lives;
let running;
let paused;
let lastTime;
let keys = {};
let accountName = "";
let hasSecretBonus = false;
let scoreSaved = false;
let stage = 1;

const RANKING_KEY = "bricks-of-olive-ranking";
const SECRET_SCORE = 155684256;
const DEFAULT_RANKING = [
  { name: "OLIVE", score: 155684256 },
  { name: "MINT", score: 98420 },
  { name: "SAGE", score: 76350 },
  { name: "LEAF", score: 52100 },
  { name: "ROSE", score: 34800 },
];

function getRanking() {
  try {
    const saved = JSON.parse(localStorage.getItem(RANKING_KEY));
    if (Array.isArray(saved)) {
      const validEntries = saved
        .filter((entry) =>
          entry &&
          typeof entry.name === "string" &&
          Number.isFinite(entry.score)
        )
        .map((entry) => ({
          name: entry.name.trim() || "プレイヤー",
          score: Math.max(0, Math.floor(entry.score)),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      if (validEntries.length > 0) return validEntries;
    }
  } catch {
    // Invalid saved data is replaced with the default ranking.
  }
  return DEFAULT_RANKING.map((entry) => ({ ...entry }));
}

function saveScore() {
  if (scoreSaved) return;
  scoreSaved = true;
  const ranking = getRanking();
  ranking.push({ name: accountName, score });
  ranking.sort((a, b) => b.score - a.score);
  localStorage.setItem(RANKING_KEY, JSON.stringify(ranking.slice(0, 10)));
  renderRanking();
}

function renderRanking() {
  const ranking = getRanking();
  rankingList.replaceChildren();

  if (ranking.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-row";
    empty.textContent = "記録はまだありません";
    rankingList.appendChild(empty);
    return;
  }

  for (const entry of ranking.slice(0, 5)) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const rankScore = document.createElement("span");
    name.textContent = entry.name;
    rankScore.className = "rank-score";
    rankScore.textContent = entry.score.toLocaleString("ja-JP");
    item.append(name, rankScore);
    rankingList.appendChild(item);
  }
}

function resetGame() {
  if (score === undefined) score = hasSecretBonus ? SECRET_SCORE : 0;
  if (lives === undefined) lives = 3;
  paddle = { x: W / 2 - 58, y: H - 46, w: 116, h: 14, speed: 620 };
  balls = [{ x: W / 2, y: H - 68, r: 8, vx: 250, vy: -330 }];
  drops = [];
  particles = [];
  paused = false;
  running = true;
  createBricks();
  updateHud();
}

function startNewGame() {
  stage = 1;
  score = hasSecretBonus ? SECRET_SCORE : 0;
  lives = 3;
  scoreSaved = false;
  resetGame();
}

function resetStage() {
  stage++;
  paddle = { x: W / 2 - 58, y: H - 46, w: 116, h: 14, speed: 620 };
  balls = [{ x: W / 2, y: H - 68, r: 8, vx: 250, vy: -330 }];
  drops = [];
  particles = [];
  paused = false;
  running = true;
  createBricks();
  updateHud();
}

function createBricks() {
  bricks = [];
  const cols = 10;
  const rows = 6;
  const gap = 8;
  const side = 44;
  const w = (W - side * 2 - gap * (cols - 1)) / cols;
  const h = 31;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const hp = row === 0 ? 2 : 1;
      bricks.push({
        x: side + col * (w + gap),
        y: 78 + row * (h + gap),
        w,
        h,
        hp,
        maxHp: hp,
        color: brickColors[row % brickColors.length]
      });
    }
  }
}

function updateHud() {
  scoreEl.textContent = score.toLocaleString("ja-JP").padStart(7, "0");
  livesEl.textContent = "●".repeat(lives).split("").join(" ");
}

function circleRectCollision(ball, rect) {
  const cx = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  return dx * dx + dy * dy <= ball.r * ball.r;
}

function burst(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 170;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2 + Math.random() * 5,
      life: 0.5 + Math.random() * 0.45,
      color
    });
  }
}

function spawnDrop(brick) {
  if (Math.random() > 0.24) return;
  const types = ["expand", "multi", "life"];
  const type = types[Math.floor(Math.random() * types.length)];
  const symbols = { expand: "↔", multi: "×3", life: "♥" };
  const colors = { expand: "#69b6ba", multi: "#ef9562", life: "#d9cf75" };
  drops.push({
    x: brick.x + brick.w / 2,
    y: brick.y + brick.h / 2,
    r: 13,
    vy: 155,
    type,
    symbol: symbols[type],
    color: colors[type]
  });
}

function applyDrop(drop) {
  if (drop.type === "expand") {
    paddle.w = Math.min(210, paddle.w + 42);
  } else if (drop.type === "multi") {
    const source = balls[0];
    if (source) {
      balls.push(
        { ...source, vx: -280, vy: -300 },
        { ...source, vx: 280, vy: -300 }
      );
    }
  } else if (drop.type === "life") {
    lives = Math.min(5, lives + 1);
  }
  burst(drop.x, drop.y, drop.color, 16);
  updateHud();
}

function update(dt) {
  if (!running || paused) return;

  if (keys.ArrowLeft || keys.KeyA) paddle.x -= paddle.speed * dt;
  if (keys.ArrowRight || keys.KeyD) paddle.x += paddle.speed * dt;
  paddle.x = Math.max(18, Math.min(W - paddle.w - 18, paddle.x));

  for (const ball of balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.x - ball.r < 18) {
      ball.x = 18 + ball.r;
      ball.vx = Math.abs(ball.vx);
    }
    if (ball.x + ball.r > W - 18) {
      ball.x = W - 18 - ball.r;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - ball.r < 18) {
      ball.y = 18 + ball.r;
      ball.vy = Math.abs(ball.vy);
    }

    if (circleRectCollision(ball, paddle) && ball.vy > 0) {
      ball.y = paddle.y - ball.r;
      const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      const speed = Math.min(560, Math.hypot(ball.vx, ball.vy) * 1.015);
      ball.vx = speed * hit * 0.92;
      ball.vy = -Math.sqrt(Math.max(160, speed * speed - ball.vx * ball.vx));
    }

    for (let i = bricks.length - 1; i >= 0; i--) {
      const brick = bricks[i];
      if (!circleRectCollision(ball, brick)) continue;

      const previousY = ball.y - ball.vy * dt;
      if (previousY + ball.r <= brick.y || previousY - ball.r >= brick.y + brick.h) {
        ball.vy *= -1;
      } else {
        ball.vx *= -1;
      }

      brick.hp--;
      score += 25;
      burst(ball.x, ball.y, brick.color, 7);
      if (brick.hp <= 0) {
        score += 75;
        spawnDrop(brick);
        bricks.splice(i, 1);
      }
      updateHud();
      break;
    }
  }

  balls = balls.filter((ball) => ball.y - ball.r < H + 30);
  if (balls.length === 0) {
    lives--;
    updateHud();
    if (lives <= 0) {
      endGame(false);
    } else {
      paddle.w = 116;
      paddle.x = W / 2 - paddle.w / 2;
      balls = [{ x: W / 2, y: H - 68, r: 8, vx: 250, vy: -330 }];
    }
  }

  if (bricks.length === 0) resetStage();

  for (let i = drops.length - 1; i >= 0; i--) {
    const drop = drops[i];
    drop.y += drop.vy * dt;
    if (circleRectCollision({ x: drop.x, y: drop.y, r: drop.r }, paddle)) {
      applyDrop(drop);
      drops.splice(i, 1);
    } else if (drop.y - drop.r > H) {
      drops.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 180 * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function endGame(won) {
  running = false;
  saveScore();
  overlay.className = "overlay";
  overlayEyebrow.textContent = won ? "STAGE CLEAR" : "GAME OVER";
  overlayTitle.textContent = won ? "WALL CLEARED" : "TRY AGAIN";
  overlayText.textContent = `スコア ${score.toLocaleString("ja-JP")}`;
  startButton.textContent = won ? "もう一度遊ぶ" : "リトライ";
}

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = "#11140f";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(236, 228, 196, 0.025)";
  ctx.lineWidth = 1;
  for (let x = 18; x < W; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, H - 18);
    ctx.stroke();
  }

  for (const brick of bricks) {
    ctx.fillStyle = brick.color;
    drawRoundedRect(brick.x, brick.y, brick.w, brick.h, 5);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(brick.x + 5, brick.y + 4, brick.w - 10, 2);
    if (brick.hp < brick.maxHp) {
      ctx.fillStyle = "rgba(20,24,17,0.25)";
      ctx.fillRect(brick.x + brick.w - 10, brick.y + 7, 4, brick.h - 14);
    }
  }

  ctx.shadowColor = "rgba(236,228,196,0.2)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ece4c4";
  drawRoundedRect(paddle.x, paddle.y, paddle.w, paddle.h, 7);
  ctx.shadowBlur = 0;

  for (const ball of balls) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = "#f4edcf";
    ctx.fill();
  }

  for (const drop of drops) {
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
    ctx.fillStyle = drop.color;
    ctx.fill();
    ctx.fillStyle = "#182019";
    ctx.font = drop.type === "multi" ? "900 10px Arial" : "900 15px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(drop.symbol, drop.x, drop.y + 0.5);
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.8);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  if (paused) {
    ctx.fillStyle = "rgba(17,20,15,0.72)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ece4c4";
    ctx.font = "900 42px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("PAUSE", W / 2, H / 2);
  }
}

function loop(time) {
  const dt = Math.min((time - (lastTime || time)) / 1000, 0.025);
  lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  pauseButton.textContent = paused ? "▶" : "Ⅱ";
}

startButton.addEventListener("click", () => {
  accountName = accountNameInput.value.trim();
  if (!accountName) {
    accountNameInput.focus();
    overlayText.textContent = "アカウント名を入力してください";
    return;
  }
  localStorage.setItem("bricks-of-olive-account", accountName);
  hasSecretBonus = accountName.includes("☆");
  startNewGame();
  overlay.classList.add("hidden");
  pauseButton.textContent = "Ⅱ";
});

pauseButton.addEventListener("click", togglePause);

window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventEvent?.();
  keys[event.code] = true;
  if (event.code === "Escape" || event.code === "KeyP") togglePause();
});

window.addEventListener("keyup", (event) => {
  keys[event.code] = false;
});

function movePaddleFromPointer(event) {
  const rect = canvas.getBoundingClientRect();
  const clientX = event.touches ? event.touches[0].clientX : event.clientX;
  const x = (clientX - rect.left) * (W / rect.width);
  paddle.x = Math.max(18, Math.min(W - paddle.w - 18, x - paddle.w / 2));
}

canvas.addEventListener("pointermove", movePaddleFromPointer);
canvas.addEventListener("pointerdown", (event) => {
  movePaddleFromPointer(event);
  if (!running) return;
});

accountNameInput.value = localStorage.getItem("bricks-of-olive-account") || "";
renderRanking();
resetGame();
running = false;
draw();
requestAnimationFrame(loop);
