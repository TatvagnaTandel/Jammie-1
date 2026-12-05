const mascot = document.querySelector(".mascot-wrap");
const root = document.documentElement;
let frame;

function updateLid() {
  frame = undefined;
  // Complete the lift even when the footer leaves only a short scroll range.
  const distance = Math.max(1, Math.min(160, root.scrollHeight - root.clientHeight));
  const progress = Math.min(1, Math.max(0, window.scrollY / distance));
  mascot.style.setProperty("--lid-progress", progress);
}

function queueUpdate() {
  frame ??= requestAnimationFrame(updateLid);
}

window.addEventListener("scroll", queueUpdate, { passive: true });
window.addEventListener("resize", queueUpdate);
window.addEventListener("pageshow", queueUpdate);
queueUpdate();
