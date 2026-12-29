(() => {
  const canvas = document.getElementById("maze-canvas");
  const ctx = canvas.getContext("2d");

  const levelDisplay = document.getElementById("level-display");
  const nodesDisplay = document.getElementById("nodes-display");
  const scoreDisplay = document.getElementById("score-display");
  const timeDisplay = document.getElementById("time-display");
  const statusText = document.getElementById("status-text");
  const overlay = document.getElementById("overlay");
  const menuView = document.getElementById("menu-view");
  const instructionsView = document.getElementById("instructions-view");
  const winView = document.getElementById("win-view");
  const alertView = document.getElementById("alert-view");
  const winTitle = document.getElementById("win-title");
  const winSubtitle = document.getElementById("win-subtitle");

  const playBtn = document.getElementById("play-btn");
  const instructionsBtn = document.getElementById("instructions-btn");
  const backMenuBtn = document.getElementById("back-menu-btn");
  const nextSectorBtn = document.getElementById("next-sector-btn");
  const winRestartBtn = document.getElementById("win-restart-btn");
  const winMenuBtn = document.getElementById("win-menu-btn");
  const retrySectorBtn = document.getElementById("retry-sector-btn");
  const alertMenuBtn = document.getElementById("alert-menu-btn");
  const menuBtn = document.getElementById("menu-btn");
  const restartBtn = document.getElementById("restart-btn");
  const stageEl = document.querySelector(".stage");
  const levelChips = document.querySelectorAll(".level-chip");

  let selectedLevel = 1;

  const state = {
    level: 1,
    cols: 13,
    rows: 13,
    grid: [],
    player: { x: 0, y: 0 },
    renderPos: { x: 0, y: 0 },
    exit: { x: 0, y: 0 },
    nodes: [],
    obstacles: [],
    bots: [],
    timedBarriers: [],
    lasers: [],
    particles: [],
    collectedNodes: 0,
    score: 0,
    sectorStartScore: 0,
    wasInWarning: false,
    running: false,
    remainingSeconds: 60,
    timerId: null,
    botTimerId: null,
  };

  // Web Audio API cyber sound synthesizer (no external assets required)
  let audioCtx = null;
  function playSound(type) {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === "collect") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1040, now + 0.14);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (type === "alert") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.linearRampToValueAtTime(140, now + 0.35);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (type === "win") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.1);
        osc.frequency.setValueAtTime(659, now + 0.2);
        osc.frequency.setValueAtTime(880, now + 0.3);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      } else if (type === "step") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(240, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.start(now);
        osc.stop(now + 0.04);
      }
    } catch (_) {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  function spawnParticles(gridX, gridY, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.02 + Math.random() * 0.06;
      state.particles.push({
        x: gridX + 0.5,
        y: gridY + 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        color,
      });
    }
  }

  function createCell(x, y) {
    return {
      x,
      y,
      visited: false,
      walls: { top: true, right: true, bottom: true, left: true },
    };
  }

  function generateMaze(cols, rows) {
    const grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        row.push(createCell(x, y));
      }
      grid.push(row);
    }

    const stack = [];
    const start = grid[0][0];
    start.visited = true;
    stack.push(start);

    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const neighbors = getUnvisitedNeighbors(current, grid, cols, rows);

      if (neighbors.length === 0) {
        stack.pop();
      } else {
        const next = neighbors[Math.floor(Math.random() * neighbors.length)];
        removeWalls(current, next);
        next.visited = true;
        stack.push(next);
      }
    }

    // Add interconnected pathways (loops) while preserving dead ends
    const extraConnections = Math.floor((cols * rows) * 0.08);
    for (let i = 0; i < extraConnections; i++) {
      const rx = Math.floor(Math.random() * (cols - 1));
      const ry = Math.floor(Math.random() * (rows - 1));
      if (Math.random() < 0.5) {
        removeWalls(grid[ry][rx], grid[ry][rx + 1]);
      } else {
        removeWalls(grid[ry][rx], grid[ry + 1][rx]);
      }
    }

    return grid;
  }

  function getUnvisitedNeighbors(cell, grid, cols, rows) {
    const neighbors = [];
    const { x, y } = cell;

    if (y > 0 && !grid[y - 1][x].visited) neighbors.push(grid[y - 1][x]);
    if (x < cols - 1 && !grid[y][x + 1].visited) neighbors.push(grid[y][x + 1]);
    if (y < rows - 1 && !grid[y + 1][x].visited) neighbors.push(grid[y + 1][x]);
    if (x > 0 && !grid[y][x - 1].visited) neighbors.push(grid[y][x - 1]);

    return neighbors;
  }

  function removeWalls(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;

    if (dx === 1) {
      a.walls.left = false;
      b.walls.right = false;
    } else if (dx === -1) {
      a.walls.right = false;
      b.walls.left = false;
    }

    if (dy === 1) {
      a.walls.top = false;
      b.walls.bottom = false;
    } else if (dy === -1) {
      a.walls.bottom = false;
      b.walls.top = false;
    }
  }

  function placeDataNodes(cols, rows, count) {
    const nodes = [];
    const occupied = new Set(["0,0", `${cols - 1},${rows - 1}`]);

    while (nodes.length < count) {
      const x = Math.floor(Math.random() * cols);
      const y = Math.floor(Math.random() * rows);
      const key = `${x},${y}`;
      if (!occupied.has(key)) {
        occupied.add(key);
        nodes.push({ x, y, collected: false });
      }
    }
    return nodes;
  }

  function isPathValid(grid, cols, rows, blockedSet, targets) {
    const visited = new Set(["0,0"]);
    const queue = [{ x: 0, y: 0 }];

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const cell = grid[y][x];
      const dirs = [
        { dx: 0, dy: -1, wall: cell.walls.top },
        { dx: 1, dy: 0, wall: cell.walls.right },
        { dx: 0, dy: 1, wall: cell.walls.bottom },
        { dx: -1, dy: 0, wall: cell.walls.left },
      ];

      for (const d of dirs) {
        if (d.wall) continue;
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const key = `${nx},${ny}`;
        if (blockedSet.has(key) || visited.has(key)) continue;
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }

    return targets.every((t) => visited.has(`${t.x},${t.y}`));
  }

  function placeObstacles(grid, cols, rows, nodes, count) {
    const obstacles = [];
    const blockedSet = new Set();
    const reserved = new Set(["0,0", `${cols - 1},${rows - 1}`]);
    nodes.forEach((n) => reserved.add(`${n.x},${n.y}`));

    const targets = [...nodes, { x: cols - 1, y: rows - 1 }];
    let attempts = 0;

    while (obstacles.length < count && attempts < 200) {
      attempts++;
      const x = Math.floor(Math.random() * cols);
      const y = Math.floor(Math.random() * rows);
      const key = `${x},${y}`;

      if (reserved.has(key) || blockedSet.has(key)) continue;

      blockedSet.add(key);
      if (isPathValid(grid, cols, rows, blockedSet, targets)) {
        obstacles.push({ x, y });
      } else {
        blockedSet.delete(key);
      }
    }

    return obstacles;
  }

  function placeBots(grid, cols, rows, obstacles, count) {
    const bots = [];
    const blocked = new Set(obstacles.map((o) => `${o.x},${o.y}`));
    const minDistFromStart = 4;
    let attempts = 0;

    while (bots.length < count && attempts < 200) {
      attempts++;
      const x = Math.floor(Math.random() * cols);
      const y = Math.floor(Math.random() * rows);
      if (x + y < minDistFromStart) continue;
      if (blocked.has(`${x},${y}`)) continue;
      if (bots.some((b) => b.x === x && b.y === y)) continue;

      const patterns = ["corridor", "roam", "hunter"];
      bots.push({
        x,
        y,
        renderX: x,
        renderY: y,
        lastX: x,
        lastY: y,
        facing: 0,
        pattern: patterns[bots.length % patterns.length],
        alerted: false,
        range: state.level === 1 ? 1.6 : 1.85,
      });
    }
    return bots;
  }

  function moveBots() {
    if (!state.running) return;
    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];

    for (const bot of state.bots) {
      const validMoves = dirs.filter((d) => !isBlocked(bot.x, bot.y, d.dx, d.dy));
      if (validMoves.length === 0) continue;

      const distToPlayer = Math.hypot(state.player.x - bot.x, state.player.y - bot.y);
      bot.alerted = distToPlayer <= bot.range + 1.5;

      let choice;
      if (bot.alerted || bot.pattern === "hunter") {
        // Respond to player proximity by steering toward player's general direction
        validMoves.sort((a, b) => {
          const da = Math.hypot(bot.x + a.dx - state.player.x, bot.y + a.dy - state.player.y);
          const db = Math.hypot(bot.x + b.dx - state.player.x, bot.y + b.dy - state.player.y);
          return da - db;
        });
        choice = validMoves[0];
      } else if (bot.pattern === "corridor") {
        const forwardMoves = validMoves.filter(
          (d) => bot.x + d.dx !== bot.lastX || bot.y + d.dy !== bot.lastY
        );
        const pool = forwardMoves.length > 0 ? forwardMoves : validMoves;
        choice = pool[0];
      } else {
        const forwardMoves = validMoves.filter(
          (d) => bot.x + d.dx !== bot.lastX || bot.y + d.dy !== bot.lastY
        );
        const pool = forwardMoves.length > 0 ? forwardMoves : validMoves;
        choice = pool[Math.floor(Math.random() * pool.length)];
      }

      bot.facing = Math.atan2(choice.dy, choice.dx);
      bot.lastX = bot.x;
      bot.lastY = bot.y;
      bot.x += choice.dx;
      bot.y += choice.dy;
    }

    checkBotDetection();
  }

  function checkBotDetection() {
    if (!state.running) return;
    let inWarningZone = false;

    for (const bot of state.bots) {
      const dist = Math.hypot(state.player.x - bot.x, state.player.y - bot.y);
      if (dist <= bot.range) {
        state.running = false;
        clearInterval(state.timerId);
        clearInterval(state.botTimerId);
        stageEl.classList.remove("warning");
        stageEl.classList.add("alert");
        statusText.textContent = "INTRUSION DETECTED";
        playSound("alert");
        spawnParticles(state.player.x, state.player.y, "#ff2a00", 18);
        showView(alertView);
        return;
      }
      if (dist <= bot.range + 1.35) {
        inWarningZone = true;
      }
    }

    if (inWarningZone) {
      stageEl.classList.add("warning");
      statusText.textContent = "WARNING: SCANNER NEAR";
      state.wasInWarning = true;
    } else {
      stageEl.classList.remove("warning");
      if (state.wasInWarning) {
        state.wasInWarning = false;
        statusText.textContent = "STEALTH RESTORED // CLEAR";
        spawnParticles(state.player.x, state.player.y, "#00f0ff", 8);
      } else {
        statusText.textContent = "STEALTH ACTIVE";
      }
    }
  }

  function placeTimedBarriers(grid, cols, rows, nodes, obstacles, count) {
    const barriers = [];
    const reserved = new Set(["0,0", `${cols - 1},${rows - 1}`]);
    nodes.forEach((n) => reserved.add(`${n.x},${n.y}`));
    obstacles.forEach((o) => reserved.add(`${o.x},${o.y}`));

    let attempts = 0;
    while (barriers.length < count && attempts < 150) {
      attempts++;
      const x = Math.floor(Math.random() * cols);
      const y = Math.floor(Math.random() * rows);
      const key = `${x},${y}`;
      if (reserved.has(key) || barriers.some((b) => b.x === x && b.y === y)) continue;
      barriers.push({ x, y, active: Math.random() < 0.5 });
    }
    return barriers;
  }

  function placeLasers(cols, rows, nodes, obstacles, count) {
    const lasers = [];
    const reserved = new Set(["0,0", `${cols - 1},${rows - 1}`]);
    nodes.forEach((n) => reserved.add(`${n.x},${n.y}`));
    obstacles.forEach((o) => reserved.add(`${o.x},${o.y}`));

    let attempts = 0;
    while (lasers.length < count && attempts < 150) {
      attempts++;
      const x = Math.floor(Math.random() * cols);
      const y = Math.floor(Math.random() * rows);
      if (x + y < 4) continue;
      const key = `${x},${y}`;
      if (reserved.has(key) || lasers.some((l) => l.x === x && l.y === y)) continue;
      lasers.push({
        x,
        y,
        angle: Math.random() * Math.PI * 2,
        speed: (Math.random() < 0.5 ? 1 : -1) * (0.025 + Math.random() * 0.02),
      });
    }
    return lasers;
  }

  function startSector(level) {
    state.level = level;
    const isTutorial = level === 1;
    state.cols = isTutorial ? 9 : Math.min(11 + level * 2, 25);
    state.rows = state.cols;
    state.grid = generateMaze(state.cols, state.rows);
    state.player = { x: 0, y: 0 };
    state.renderPos = { x: 0, y: 0 };
    state.exit = { x: state.cols - 1, y: state.rows - 1 };

    const nodeCount = isTutorial ? 3 : Math.min(3 + level, 10);
    state.nodes = placeDataNodes(state.cols, state.rows, nodeCount);

    const obstacleCount = isTutorial ? 2 : Math.min(2 + level * 2, 12);
    state.obstacles = placeObstacles(state.grid, state.cols, state.rows, state.nodes, obstacleCount);

    const botCount = isTutorial ? 1 : Math.min(1 + level, 5);
    state.bots = placeBots(state.grid, state.cols, state.rows, state.obstacles, botCount);

    state.timedBarriers = isTutorial
      ? []
      : placeTimedBarriers(state.grid, state.cols, state.rows, state.nodes, state.obstacles, Math.min(2 + level, 8));
    state.lasers = isTutorial
      ? []
      : placeLasers(state.cols, state.rows, state.nodes, state.obstacles, Math.min(level, 4));

    state.collectedNodes = 0;
    state.particles = [];
    state.wasInWarning = false;
    state.sectorStartScore = state.score;
    state.remainingSeconds = isTutorial ? 90 : Math.max(45, 50 + level * 15);
    state.running = true;

    overlay.classList.add("hidden");
    stageEl.classList.remove("warning", "alert");
    statusText.textContent = isTutorial
      ? "TUTORIAL: MOVE (WASD/ARROWS), AVOID BOT, COLLECT 3 NODES"
      : "STEALTH ACTIVE";
    updateHUD();
    startTimer();
    if (state.botTimerId) clearInterval(state.botTimerId);
    const botInterval = isTutorial ? 750 : Math.max(380, 560 - level * 40);
    state.botTimerId = setInterval(moveBots, botInterval);
    draw();
  }

  function startTimer() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = setInterval(() => {
      if (!state.running) return;
      state.remainingSeconds--;
      updateHUD();
      if (state.remainingSeconds <= 0) {
        state.running = false;
        clearInterval(state.timerId);
        clearInterval(state.botTimerId);
        stageEl.classList.remove("warning");
        stageEl.classList.add("alert");
        statusText.textContent = "TRACE COMPLETE";
        document.getElementById("alert-subtitle").textContent =
          "Countdown expired. Security trace locked down the sector.";
        showView(alertView);
      }
    }, 1000);
  }

  function formatTime(totalSeconds) {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function updateHUD() {
    levelDisplay.textContent = String(state.level).padStart(2, "0");
    nodesDisplay.textContent = `${state.collectedNodes} / ${state.nodes.length}`;
    scoreDisplay.textContent = String(state.score).padStart(4, "0");
    timeDisplay.textContent = formatTime(Math.max(0, state.remainingSeconds));
  }

  function isBlocked(x, y, dx, dy) {
    const nx = x + dx;
    const ny = y + dy;

    if (nx < 0 || nx >= state.cols || ny < 0 || ny >= state.rows) return true;
    if (state.obstacles.some((o) => o.x === nx && o.y === ny)) return true;
    if (state.timedBarriers.some((b) => b.active && b.x === nx && b.y === ny)) return true;

    const cell = state.grid[y][x];
    if (dx === 1 && cell.walls.right) return true;
    if (dx === -1 && cell.walls.left) return true;
    if (dy === 1 && cell.walls.bottom) return true;
    if (dy === -1 && cell.walls.top) return true;

    return false;
  }

  function tryMove(dx, dy) {
    if (!state.running) return;

    const { x, y } = state.player;
    if (isBlocked(x, y, dx, dy)) {
      // Subtle tactile bump against blocked wall/boundary
      state.renderPos.x = x + dx * 0.12;
      state.renderPos.y = y + dy * 0.12;
      return;
    }

    state.player.x = x + dx;
    state.player.y = y + dy;
    playSound("step");
    spawnParticles(x, y, "#00f0ff", 4);

    checkNodeCollection();
    checkBotDetection();
    checkExit();
  }

  function checkNodeCollection() {
    for (const node of state.nodes) {
      if (!node.collected && node.x === state.player.x && node.y === state.player.y) {
        node.collected = true;
        state.collectedNodes++;
        state.score += 100;
        playSound("collect");
        spawnParticles(node.x, node.y, "#c084fc", 14);
        updateHUD();
      }
    }
  }

  function showView(view) {
    overlay.classList.remove("hidden");
    menuView.classList.add("hidden");
    instructionsView.classList.add("hidden");
    winView.classList.add("hidden");
    alertView.classList.add("hidden");
    view.classList.remove("hidden");
  }

  function checkExit() {
    const allCollected = state.collectedNodes === state.nodes.length;
    if (
      allCollected &&
      state.player.x === state.exit.x &&
      state.player.y === state.exit.y
    ) {
      state.running = false;
      clearInterval(state.timerId);
      clearInterval(state.botTimerId);
      const totalAllowed = state.level === 1 ? 90 : Math.max(45, 50 + state.level * 15);
      const completionTime = Math.max(0, totalAllowed - state.remainingSeconds);
      state.score += 250 * state.level;
      playSound("win");
      updateHUD();
      statusText.textContent = "SECTOR CLEARED";
      winTitle.textContent = `SECTOR ${String(state.level).padStart(2, "0")} CLEARED`;
      winSubtitle.textContent = `Completion Time: ${formatTime(completionTime)} | Score: ${state.score}`;
      showView(winView);
    }
  }

  function draw() {
    const size = canvas.width;
    const cellSize = size / state.cols;

    // Dark navy background
    ctx.fillStyle = "#040a18";
    ctx.fillRect(0, 0, size, size);

    // Subtle digital grid & neon blue pathway tint
    ctx.strokeStyle = "rgba(27, 110, 243, 0.18)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= state.cols; i++) {
      const pos = i * cellSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // Glowing cyan maze walls
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = Math.max(1.5, cellSize * 0.08);
    ctx.shadowColor = "rgba(0, 240, 255, 0.65)";
    ctx.shadowBlur = 8;

    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const cell = state.grid[y][x];
        const px = x * cellSize;
        const py = y * cellSize;

        ctx.beginPath();
        if (cell.walls.top) {
          ctx.moveTo(px, py);
          ctx.lineTo(px + cellSize, py);
        }
        if (cell.walls.right) {
          ctx.moveTo(px + cellSize, py);
          ctx.lineTo(px + cellSize, py + cellSize);
        }
        if (cell.walls.bottom) {
          ctx.moveTo(px + cellSize, py + cellSize);
          ctx.lineTo(px, py + cellSize);
        }
        if (cell.walls.left) {
          ctx.moveTo(px, py + cellSize);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    ctx.shadowBlur = 0;

    // Entrance marker at (0, 0)
    const inX = 0.5 * cellSize;
    const inY = 0.5 * cellSize;
    ctx.strokeStyle = "rgba(27, 110, 243, 0.85)";
    ctx.lineWidth = Math.max(1.5, cellSize * 0.06);
    ctx.strokeRect(
      cellSize * 0.16,
      cellSize * 0.16,
      cellSize * 0.68,
      cellSize * 0.68
    );
    ctx.fillStyle = "rgba(0, 240, 255, 0.7)";
    ctx.font = `bold ${Math.max(8, Math.floor(cellSize * 0.22))}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IN", inX, inY);

    // Exit portal (locked: purple, unlocked: glowing cyan)
    const exitUnlocked = state.collectedNodes === state.nodes.length;
    const ex = (state.exit.x + 0.5) * cellSize;
    const ey = (state.exit.y + 0.5) * cellSize;
    ctx.fillStyle = exitUnlocked ? "#00f0ff" : "rgba(168, 85, 247, 0.45)";
    ctx.shadowColor = exitUnlocked ? "#00f0ff" : "#a855f7";
    ctx.shadowBlur = exitUnlocked ? 12 : 6;
    ctx.beginPath();
    ctx.arc(ex, ey, cellSize * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = exitUnlocked ? "#030816" : "#e2e8f0";
    ctx.font = `bold ${Math.max(7, Math.floor(cellSize * 0.2))}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXIT", ex, ey);

    // Firewall obstacles
    for (const obs of state.obstacles) {
      const ox = obs.x * cellSize + cellSize * 0.18;
      const oy = obs.y * cellSize + cellSize * 0.18;
      const oSize = cellSize * 0.64;
      ctx.fillStyle = "rgba(255, 42, 133, 0.25)";
      ctx.strokeStyle = "#ff2a85";
      ctx.lineWidth = Math.max(1.5, cellSize * 0.05);
      ctx.fillRect(ox, oy, oSize, oSize);
      ctx.strokeRect(ox, oy, oSize, oSize);
    }

    // Purple highlight data nodes (pulsing digital collectables)
    const nodePulse = 0.85 + Math.sin(performance.now() * 0.008) * 0.2;
    for (const node of state.nodes) {
      if (node.collected) continue;
      const nx = (node.x + 0.5) * cellSize;
      const ny = (node.y + 0.5) * cellSize;
      const half = cellSize * 0.16 * nodePulse;
      ctx.fillStyle = "#c084fc";
      ctx.shadowColor = "#a855f7";
      ctx.shadowBlur = 12;
      ctx.fillRect(nx - half, ny - half, half * 2, half * 2);
      ctx.shadowBlur = 0;
    }

    // Neon particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(p.x * cellSize, p.y * cellSize, Math.max(1.5, cellSize * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    // Timed security barriers
    for (const barrier of state.timedBarriers) {
      const bx = barrier.x * cellSize + cellSize * 0.14;
      const by = barrier.y * cellSize + cellSize * 0.14;
      const bSize = cellSize * 0.72;
      if (barrier.active) {
        ctx.fillStyle = "rgba(255, 159, 28, 0.28)";
        ctx.strokeStyle = "#ff9f1c";
        ctx.lineWidth = Math.max(1.5, cellSize * 0.06);
        ctx.fillRect(bx, by, bSize, bSize);
        ctx.strokeRect(bx, by, bSize, bSize);
      } else {
        ctx.strokeStyle = "rgba(255, 159, 28, 0.25)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(bx, by, bSize, bSize);
        ctx.setLineDash([]);
      }
    }

    // Rotating laser scanners
    for (const laser of state.lasers) {
      const lx = (laser.x + 0.5) * cellSize;
      const ly = (laser.y + 0.5) * cellSize;
      const beamLen = cellSize * 1.15;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(laser.angle);
      ctx.strokeStyle = "#ff2a85";
      ctx.lineWidth = Math.max(2, cellSize * 0.06);
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(-beamLen, 0);
      ctx.lineTo(beamLen, 0);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#ff2a85";
      ctx.beginPath();
      ctx.arc(lx, ly, cellSize * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemy scanning bots (red/orange) with animated detection zones
    const scanPulse = 0.88 + Math.sin(performance.now() * 0.006) * 0.12;
    for (const bot of state.bots) {
      const bx = (bot.renderX + 0.5) * cellSize;
      const by = (bot.renderY + 0.5) * cellSize;
      const dist = Math.hypot(state.player.x - bot.x, state.player.y - bot.y);
      const isWarning = state.running && dist <= bot.range + 1.35;

      // Outer warning zone ring
      ctx.strokeStyle = isWarning
        ? "rgba(255, 159, 28, 0.55)"
        : "rgba(255, 107, 0, 0.2)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(bx, by, (bot.range + 1.2) * cellSize, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner detection zone aura
      ctx.fillStyle = isWarning
        ? "rgba(255, 42, 0, 0.24)"
        : "rgba(255, 69, 0, 0.14)";
      ctx.strokeStyle = isWarning
        ? "rgba(255, 42, 0, 0.75)"
        : "rgba(255, 107, 0, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, bot.range * cellSize * scanPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Directional scanning cone
      const coneSpread = bot.alerted ? 0.65 : 0.45;
      ctx.fillStyle = bot.alerted
        ? "rgba(255, 42, 0, 0.35)"
        : "rgba(255, 159, 28, 0.22)";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.arc(
        bx,
        by,
        (bot.range + 0.5) * cellSize,
        bot.facing - coneSpread,
        bot.facing + coneSpread
      );
      ctx.closePath();
      ctx.fill();

      // Bot body
      ctx.fillStyle = isWarning ? "#ff2a00" : "#ff4500";
      ctx.shadowColor = "#ff2a00";
      ctx.shadowBlur = isWarning ? 14 : 10;
      ctx.beginPath();
      ctx.arc(bx, by, cellSize * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Scanning eye
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(bx, by, cellSize * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // Futuristic digital cyber agent avatar
    const px = (state.renderPos.x + 0.5) * cellSize;
    const py = (state.renderPos.y + 0.5) * cellSize;
    const time = performance.now() * 0.004;

    ctx.save();
    ctx.translate(px, py);

    // Rotating holographic targeting ring
    ctx.save();
    ctx.rotate(time);
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = Math.max(1.5, cellSize * 0.06);
    ctx.setLineDash([cellSize * 0.18, cellSize * 0.12]);
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner neon diamond core
    const r = cellSize * 0.2;
    ctx.fillStyle = "#1b6ef3";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, cellSize * 0.04);
    ctx.shadowColor = "#1b6ef3";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing visor dot
    ctx.fillStyle = "#00f0ff";
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * 0.07, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"].includes(key)) {
      e.preventDefault();
    }
    if (key === "arrowup" || key === "w") tryMove(0, -1);
    else if (key === "arrowdown" || key === "s") tryMove(0, 1);
    else if (key === "arrowleft" || key === "a") tryMove(-1, 0);
    else if (key === "arrowright" || key === "d") tryMove(1, 0);
  });

  levelChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      levelChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      selectedLevel = Number(chip.dataset.level);
    });
  });

  playBtn.addEventListener("click", () => {
    state.score = 0;
    startSector(selectedLevel);
  });

  instructionsBtn.addEventListener("click", () => {
    showView(instructionsView);
  });

  backMenuBtn.addEventListener("click", () => {
    showView(menuView);
  });

  nextSectorBtn.addEventListener("click", () => {
    startSector(state.level + 1);
  });

  winMenuBtn.addEventListener("click", () => {
    state.running = false;
    clearInterval(state.timerId);
    statusText.textContent = "STANDBY";
    showView(menuView);
  });

  function restartCurrentSector() {
    state.score = state.sectorStartScore;
    startSector(state.level);
  }

  winRestartBtn.addEventListener("click", restartCurrentSector);
  retrySectorBtn.addEventListener("click", restartCurrentSector);

  alertMenuBtn.addEventListener("click", () => {
    state.running = false;
    clearInterval(state.timerId);
    clearInterval(state.botTimerId);
    statusText.textContent = "STANDBY";
    showView(menuView);
  });

  menuBtn.addEventListener("click", () => {
    state.running = false;
    clearInterval(state.timerId);
    statusText.textContent = "STANDBY";
    showView(menuView);
  });

  restartBtn.addEventListener("click", restartCurrentSector);

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const side = Math.max(240, Math.floor(Math.min(rect.width, rect.height)));
    if (canvas.width !== side || canvas.height !== side) {
      canvas.width = side;
      canvas.height = side;
      draw();
    }
  }

  function animate() {
    const speed = 0.28;
    state.renderPos.x += (state.player.x - state.renderPos.x) * speed;
    state.renderPos.y += (state.player.y - state.renderPos.y) * speed;

    for (const bot of state.bots) {
      bot.renderX += (bot.x - bot.renderX) * 0.2;
      bot.renderY += (bot.y - bot.renderY) * 0.2;
    }

    for (const laser of state.lasers) {
      laser.angle += laser.speed;
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.035;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    draw();
    requestAnimationFrame(animate);
  }

  // Toggle timed security barriers every 2.2 seconds
  setInterval(() => {
    if (!state.running) return;
    for (const barrier of state.timedBarriers) {
      // Do not lock a barrier directly on top of the player
      if (barrier.x === state.player.x && barrier.y === state.player.y) continue;
      barrier.active = !barrier.active;
    }
  }, 2200);

  window.addEventListener("resize", resizeCanvas);

  // Initial render
  state.grid = generateMaze(state.cols, state.rows);
  state.exit = { x: state.cols - 1, y: state.rows - 1 };
  resizeCanvas();
  requestAnimationFrame(animate);
})();
