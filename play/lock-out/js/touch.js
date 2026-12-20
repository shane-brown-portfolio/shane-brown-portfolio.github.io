/*
    TOUCH INPUT
    - Swipe on the board to steer; the swipe re-anchors after each turn.
*/

if (canvas) {
    const SWIPE_MIN = 14; // px of finger travel before a direction counts
    let anchor = null;

    canvas.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse") return;
        anchor = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener("pointermove", e => {
        if (!anchor || !gameState.playing || gameState.paused) return;

        let dx = e.clientX - anchor.x;
        let dy = e.clientY - anchor.y;
        if (boardTurned.matches) [dx, dy] = [dy, -dx]; // board is drawn rotated 90 degrees clockwise
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;

        if (Math.abs(dx) > Math.abs(dy))
            player.requestedDir = dx > 0 ? "right" : "left";
        else
            player.requestedDir = dy > 0 ? "down" : "up";

        anchor = { x: e.clientX, y: e.clientY };
    });

    const endSwipe = () => { anchor = null; };
    canvas.addEventListener("pointerup", endSwipe);
    canvas.addEventListener("pointercancel", endSwipe);

    if (matchMedia("(pointer: coarse)").matches)
        document.getElementById("instruction").textContent = "Swipe on the board to move.";
}
