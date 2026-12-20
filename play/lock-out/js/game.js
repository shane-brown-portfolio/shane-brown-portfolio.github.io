/*
    INPUT
    - Keyboard event listeners for moving the player.
*/

document.addEventListener("keydown", e => {
    if (!gameState.playing) return;

    if (e.key.toLowerCase() === 'p') {
        togglePause();
        return;
    }

    if (gameState.paused) return;

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key))
        e.preventDefault();

    // A turned board is drawn rotated clockwise, so screen directions map to game directions
    const turnedKeys = { ArrowDown: "right", ArrowLeft: "down", ArrowRight: "up", ArrowUp: "left" };
    if (boardTurned.matches && turnedKeys[e.key]) {
        player.requestedDir = turnedKeys[e.key];
        return;
    }

    if (e.key === "ArrowUp")
        player.requestedDir = "up";

    if (e.key === "ArrowDown")
        player.requestedDir = "down";

    if (e.key === "ArrowLeft")
        player.requestedDir = "left";

    if (e.key === "ArrowRight")
        player.requestedDir = "right";
});

/*
    GAME CONTROL & LOSS
    - Level transitioning, resets, and death handling.
*/

function playHitSound() {
    if (!gameState.soundEnabled) return;
    hitSound.currentTime = 0;
    hitSound.play().catch(e => console.log("Sound play prevented:", e));
}

function loseLife() {
    if (!gameState.playing || gameState.gameOver) return;

    playHitSound();
    gameState.lives--;
    if (gameState.lives < 0) gameState.lives = 0;
    document.getElementById("livesDisplay").textContent = gameState.lives;

    if (gameState.lives <= 0) {
        gameState.playing = false;
        gameState.gameOver = true; // Set flag immediately for visibility
        // Use setTimeout to allow the HUD to update to 0 before the prompt/alert blocks execution
        setTimeout(() => {
            const finalScore = gameState.score;

            // Check if this is a high score
            const highScores = getHighScores();
            const isHighScore = finalScore > 0 && (highScores.length < 10 || (highScores.length > 0 && finalScore > highScores[highScores.length - 1].score));

            if (isHighScore) {
                const playerName = prompt(`Game Over!\n\nLevels Complete: ${gameState.level - 1}\nScore: ${finalScore}\n\nYou made the high score list!\nEnter your name:`, 'Player');
                if (playerName) {
                    saveHighScore(playerName.substring(0, 20), gameState.level - 1, finalScore);
                    showHighScores();
                }
            }
            else {
                alert(`Game Over!\n\nLevels Complete: ${gameState.level - 1}\nScore: ${finalScore}`);
            }
        }, 10);
    }
    else {
        resetLevel(true, true);
    }
}

function nextLevel() {
    gameState.level++;
    gameState.score += 100;
    document.getElementById("scoreDisplay").textContent = gameState.score;
    if (gameState.level % 3 === 0 && gameState.difficulty < 3) {
        gameState.difficulty++;
    }
    resetLevel(false, false);
}

function resetLevel(keepGrid = false, keepEnemies = false) {
    if (!keepGrid) {
        initGrid();
    }
    else {
        // Clear any leftover trail (value 3)
        for (let y = 0; y < GRID_ROWS; y++) {
            for (let x = 0; x < GRID_COLS; x++) {
                if (grid[y][x] === 3)
                    grid[y][x] = 0;
            }
        }
    }

    if (!keepEnemies)
        initEnemies();

    initBorderMarble();
    player.x = (17 * CELL) + CELL / 2; // Cell 18
    player.y = (0 * CELL) + CELL / 2;  // Top Row
    player.dir = null;
    player.requestedDir = null;
    capturing = false;
    trailCells = [];
    levelCompleteShown = false;
}

function startGame(d) {
    gameState.playing = true;
    gameState.gameOver = false;
    gameState.lives = (gameState.difficulty === 1) ? 4 : 3;
    gameState.level = 1;
    gameState.score = 0;
    document.getElementById("livesDisplay").textContent = gameState.lives;
    document.getElementById("scoreDisplay").textContent = 0;

    // Reset pause state when starting a new game
    gameState.paused = false;
    const icon = document.getElementById("pauseIcon");
    if (icon) {
        icon.src = "icons/pause.svg";
        icon.alt = "Pause";
    }

    resetLevel(false, false);
}

function togglePause() {
    if (!gameState.playing) return;
    gameState.paused = !gameState.paused;
    const icon = document.getElementById("pauseIcon");
    if (icon) {
        icon.src = gameState.paused ? "icons/play.svg" : "icons/pause.svg";
        icon.alt = gameState.paused ? "Play" : "Pause";
    }
}

/*
    GRID INIT    
    - Populates the 2D array matrix with empty / border tiles.
*/
function initGrid() {
    grid = [];
    for (let y = 0; y < GRID_ROWS; y++) {
        grid[y] = new Array(GRID_COLS).fill(0);
    }

    for (let x = 0; x < GRID_COLS; x++) {
        for (let i = 0; i < BORDER; i++) {
            grid[i][x] = 2;
            grid[GRID_ROWS - 1 - i][x] = 2;
        }
    }

    for (let y = 0; y < GRID_ROWS; y++) {
        for (let i = 0; i < BORDER; i++) {
            grid[y][i] = 2;
            grid[y][GRID_COLS - 1 - i] = 2;
        }
    }
    staticDirty = true;
}

/*
    DRAW
    - Renders the canvas pixels each frame based on state.
*/

function drawGrid(ctx) {
    ctx.strokeStyle = "rgba(0, 0, 0, 0.25)"; // Light, transparent grid lines
    for (let x = 0; x <= GRID_COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, H);
        ctx.stroke();
    }
    for (let y = 0; y <= GRID_ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(W, y * CELL);
        ctx.stroke();
    }
}

// Walls and grid lines only change when a region is captured, so they are
// painted once onto a hidden canvas and copied each frame.
let staticLayer = null;

function rebuildStaticLayer() {
    if (!staticLayer) {
        staticLayer = document.createElement("canvas");
        staticLayer.width = W;
        staticLayer.height = H;
    }
    const c = staticLayer.getContext("2d");

    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, H);
    drawGrid(c);

    for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
            if (grid[y][x] === 1 || grid[y][x] === 2) {
                c.fillStyle = "#111";
                c.fillRect(x * CELL, y * CELL, CELL, CELL);
                c.strokeStyle = "#777";
                c.strokeRect(x * CELL, y * CELL, CELL, CELL);
            }
        }
    }
    staticDirty = false;
}

// Marbles are shaded once per size and colour, then stamped each frame.
const marbleSprites = {};

function marbleSprite(r, light, dark) {
    const key = r + light + dark;
    if (!marbleSprites[key]) {
        const c = document.createElement("canvas");
        c.width = c.height = Math.ceil(r * 2);
        const k = c.getContext("2d");
        const grad = k.createRadialGradient(r - r / 3, r - r / 3, r / 10, r, r, r);
        grad.addColorStop(0, light);
        grad.addColorStop(1, dark);
        k.fillStyle = grad;
        k.beginPath();
        k.arc(r, r, r, 0, Math.PI * 2);
        k.fill();
        marbleSprites[key] = c;
    }
    return marbleSprites[key];
}

// How far we are between the last update and the next one (0 to 1), so marbles
// glide smoothly even when updates and screen refreshes don't line up.
let renderAlpha = 1;

function renderPos(m) {
    // A big jump means the marble was reset or moved, so don't glide across the board
    if (m.px === undefined || Math.hypot(m.x - m.px, m.y - m.py) > 10)
        return { x: m.x, y: m.y };
    return {
        x: m.px + (m.x - m.px) * renderAlpha,
        y: m.py + (m.y - m.py) * renderAlpha
    };
}

function drawMarble(m, light, dark) {
    const r = m.r || m.radius;
    const p = renderPos(m);
    ctx.drawImage(marbleSprite(r, light, dark), p.x - r, p.y - r);
}

let lastPercentText = "";

function draw() {
    if (!ctx) return;

    if (staticDirty) rebuildStaticLayer();
    ctx.drawImage(staticLayer, 0, 0);

    // Trail cells change as the player moves
    ctx.fillStyle = "#0849fc";
    for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
            if (grid[y][x] === 3)
                ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }
    }

    if (gameState.playing || gameState.gameOver) {
        enemies.forEach(e => drawMarble(e, "#ff8888", "#aa0000"));
        if (borderMarble)
            drawMarble(borderMarble, "#ffffff", "#666666");
    }

    // Determine when to draw the blue capture box
    let drawBox = capturing;
    if (drawBox) {
        let leftEdge = player.x - player.radius;
        let rightEdge = player.x + player.radius;
        let topEdge = player.y - player.radius;
        let bottomEdge = player.y + player.radius;

        let minX = Math.max(0, Math.floor(leftEdge / CELL));
        let maxX = Math.min(GRID_COLS - 1, Math.floor(rightEdge / CELL));
        let minY = Math.max(0, Math.floor(topEdge / CELL));
        let maxY = Math.min(GRID_ROWS - 1, Math.floor(bottomEdge / CELL));

        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                if (grid[y][x] === 1 || grid[y][x] === 2) {
                    drawBox = false;
                    break;
                }
            }
            if (!drawBox)
                break;
        }
    }

    // Draw the blue capture box
    if (drawBox) {
        ctx.fillStyle = "#0849fc";
        const p = renderPos(player);
        ctx.fillRect(p.x - (CELL / 2), p.y - (CELL / 2), CELL, CELL);
    }

    drawMarble(player, "#88ccff", "#0055aa");

    // Update HUD and check win condition
    if (gameState.playing) {
        let pct = getFillPercent();
        const text = (pct * 100).toFixed(1) + "%";
        if (text !== lastPercentText) {
            document.getElementById("percentDisplay").textContent = text;
            lastPercentText = text;
        }

        if (pct >= WIN_PERCENT && !levelCompleteShown) {
            levelCompleteShown = true;
            setTimeout(() => {
                alert("Level Complete!");
                nextLevel();
            }, 100);
        }
    }
}

/*
    LOOP ENTRY
    - The primary recursive update loop.
*/

// Movement is per update, so updates run at a fixed rate no matter how fast
// the display refreshes. Raise UPDATES_PER_SECOND to speed the game up.
// Phones run slower than desktop
const UPDATES_PER_SECOND = matchMedia("(pointer: coarse)").matches ? 60 : 80;
const STEP_MS = 1000 / UPDATES_PER_SECOND;
let lastFrame = null;
let pending = 0;

function gameLoop(now) {
    if (lastFrame === null) lastFrame = now;
    pending += Math.min(now - lastFrame, 250); // cap so a background tab doesn't fast-forward
    lastFrame = now;

    const running = gameState.playing && !gameState.paused;
    while (pending >= STEP_MS) {
        if (running) {
            [player, borderMarble, ...enemies].forEach(m => {
                if (m) { m.px = m.x; m.py = m.y; }
            });
            movePlayer();
            moveEnemies();
            moveBorderMarble();
        }
        pending -= STEP_MS;
    }

    renderAlpha = running ? pending / STEP_MS : 1;
    draw();
    requestAnimationFrame(gameLoop);
}

// Initial game loop
if (canvas) {
    initGrid();
    requestAnimationFrame(gameLoop);
}
