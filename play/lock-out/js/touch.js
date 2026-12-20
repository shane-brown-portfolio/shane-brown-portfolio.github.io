/*
    TOUCH INPUT
    - Swipe anywhere on the page to steer; the swipe re-anchors after each turn.
*/

if (canvas) {
    const SWIPE_MIN = 14; // px of finger travel before a direction counts
    let anchor = null;

    // Listen on the whole page so a swipe that starts off the board still steers
    document.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse" || e.target.closest(".modal")) return;
        anchor = { x: e.clientX, y: e.clientY };
    });

    document.addEventListener("pointermove", e => {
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

    // Older iOS ignores touch-action, so cancel page drags outright
    document.addEventListener("touchmove", e => {
        if (!e.target.closest(".modal")) e.preventDefault();
    }, { passive: false });

    const endSwipe = () => { anchor = null; };
    document.addEventListener("pointerup", endSwipe);
    document.addEventListener("pointercancel", endSwipe);

    if (matchMedia("(pointer: coarse)").matches)
        document.getElementById("instruction").textContent = "Swipe anywhere to move.";
}
