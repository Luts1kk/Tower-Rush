const goButton = document.querySelector(".btn-go");
const screen = document.querySelector(".game-screen");
const centerHouse = document.querySelector(".center-house");
const activeDrop = document.querySelector(".active-drop");
const activeBlock = document.querySelector(".active-block");
const rope = document.querySelector(".rope");
const towerLayer = document.querySelector(".tower-layer");
const DROP_START_Y = 6;
// Roof surface inside house1 image bounds (percentage of house height).
const PLATFORM_ROOF_RATIO = 0.09;
const STACK_CONTACT_OVERLAP = 11;
const PLATFORM_X_CLAMP = 50;

const blockSprites = [
  "./U220_35_assets/house2.png",
  "./U220_35_assets/house3.png",
  "./U220_35_assets/house4.png",
];

const BLOCK_SURFACE_INSETS = {
  "house2.png": 3,
  "house3.png": 20,
  "house4.png": 4,
};

const BLOCK_ROPE_LENGTHS = {
  "house2.png": 80,
  "house3.png": 100,
  "house4.png": 80,
};

const BLOCK_HANG_OFFSETS = {
  "house2.png": -15,
  "house3.png": -40,
  "house4.png": -15,
};

const state = {
  swingX: 0,
  swingRange: 135,
  swingTime: 0,
  swingSpeed: 0.22,
  isDropping: false,
  dropY: 0,
  dropX: 0,
  dropBlockWidth: 0,
  dropBlockHeight: 0,
  dropVelocity: 0,
  dropBlockEl: null,
  gravity: 1600,
  ropeLength: 100,
  spriteIndex: 0,
  stack: [],
  towerCenterX: 0,
  platformTopY: 0,
  lastTs: 0,
  swayTime: 0,
  swayAmplitude: 5.5,
  swaySpeed: 0.8,
};

function getIdleSwayAngle() {
  return Math.sin(state.swayTime * state.swaySpeed * Math.PI * 2) * state.swayAmplitude;
}

function renderActiveDrop(baseY) {
  const swayAngle = state.isDropping ? 0 : getIdleSwayAngle();
  activeDrop.style.top = `${baseY}px`;
  activeDrop.style.transform = `translateX(-50%) rotate(${swayAngle}deg)`;
  activeBlock.style.transform = "rotate(0deg)";
}

function getPlatformTop() {
  const screenRect = screen.getBoundingClientRect();
  const houseRect = centerHouse.getBoundingClientRect();
  state.towerCenterX = houseRect.left - screenRect.left + houseRect.width / 2;
  return houseRect.top - screenRect.top + houseRect.height * PLATFORM_ROOF_RATIO;
}

function getBlockSize() {
  return activeBlock.getBoundingClientRect().height || 86;
}

function getStackTopY() {
  if (state.stack.length === 0) {
    return state.platformTopY;
  }
  return state.stack[state.stack.length - 1].surfaceY;
}

function setCurrentSprite() {
  activeBlock.src = blockSprites[state.spriteIndex % blockSprites.length];
  state.ropeLength = getBlockRopeLength(activeBlock.src);
  rope.style.height = `${state.ropeLength}px`;
  activeBlock.style.marginTop = `${getBlockHangOffset(activeBlock.src)}px`;
}

function clearFallingBlock() {
  if (state.dropBlockEl) {
    state.dropBlockEl.remove();
    state.dropBlockEl = null;
  }
  state.dropBlockWidth = 0;
  state.dropBlockHeight = 0;
}

function spawnNextBlock() {
  state.spriteIndex += 1;
  setCurrentSprite();
  state.isDropping = false;
  state.dropY = 0;
  state.dropX = 0;
  state.dropVelocity = 0;
  clearFallingBlock();
  activeBlock.style.visibility = "visible";
}

function getBlockName(src) {
  return src.split("/").pop() || "";
}

function getBlockSurfaceInset(src) {
  const blockName = getBlockName(src);
  return BLOCK_SURFACE_INSETS[blockName] ?? 4;
}

function getBlockRopeLength(src) {
  const blockName = getBlockName(src);
  return BLOCK_ROPE_LENGTHS[blockName] ?? 100;
}

function getBlockHangOffset(src) {
  const blockName = getBlockName(src);
  return BLOCK_HANG_OFFSETS[blockName] ?? -1;
}

function getFirstBlockXBounds(blockWidth) {
  return {
    min: state.towerCenterX - (PLATFORM_X_CLAMP + blockWidth / 2),
    max: state.towerCenterX + (PLATFORM_X_CLAMP + blockWidth / 2),
  };
}

function placeCurrentBlock(y, x = state.towerCenterX) {
  const placed = document.createElement("img");
  placed.className = "placed-block";
  placed.src = activeBlock.src;
  placed.style.left = `${x}px`;
  placed.style.top = `${y}px`;
  towerLayer.appendChild(placed);
  state.stack.push({
    y,
    src: placed.src,
    surfaceY: y + getBlockSurfaceInset(placed.src),
  });
}

function createFallingBlock() {
  const screenRect = screen.getBoundingClientRect();
  const blockRect = activeBlock.getBoundingClientRect();
  const blockWidth = activeBlock.offsetWidth;
  const blockHeight = activeBlock.offsetHeight;

  state.dropX = blockRect.left - screenRect.left + blockRect.width / 2;
  state.dropY = blockRect.top - screenRect.top;
  state.dropBlockWidth = blockWidth;
  state.dropBlockHeight = blockHeight;

  // Clamp first block at detach time to avoid sudden X snap at landing.
  if (state.stack.length === 0) {
    const { min, max } = getFirstBlockXBounds(blockWidth);
    state.dropX = Math.min(Math.max(state.dropX, min), max);
  }

  const fallingBlock = document.createElement("img");
  fallingBlock.className = "falling-block";
  fallingBlock.src = activeBlock.src;
  fallingBlock.style.width = `${blockWidth}px`;
  fallingBlock.style.left = `${state.dropX}px`;
  fallingBlock.style.top = `${state.dropY}px`;
  towerLayer.appendChild(fallingBlock);

  state.dropBlockEl = fallingBlock;
  activeBlock.style.visibility = "hidden";
}

function resetGame() {
  towerLayer.textContent = "";
  state.stack = [];
  state.spriteIndex = 0;
  state.swingX = 0;
  state.swingTime = 0;
  state.platformTopY = getPlatformTop();
  state.dropY = 0;
  state.dropX = 0;
  state.dropVelocity = 0;
  state.dropBlockEl = null;
  state.isDropping = false;
  state.swayTime = 0;
  setCurrentSprite();
  renderActiveDrop(DROP_START_Y);
  activeDrop.style.left = `${state.towerCenterX}px`;
}

function handleDropClick() {
  if (!state.isDropping) {
    createFallingBlock();
    state.isDropping = true;
    state.dropVelocity = 120;
    return;
  }
  resetGame();
}

function updateSwing(dt) {
  state.swingTime += dt;
  state.swingX = Math.sin(state.swingTime * state.swingSpeed * Math.PI * 2) * state.swingRange;
  activeDrop.style.left = `${state.towerCenterX + state.swingX}px`;
}

function updateDrop(dt) {
  state.swayTime += dt;

  if (!state.isDropping) {
    renderActiveDrop(DROP_START_Y);
    return;
  }

  state.dropVelocity += state.gravity * dt;
  state.dropY += state.dropVelocity * dt;

  const topY = getStackTopY();
  const blockHeight = state.dropBlockHeight || getBlockSize();
  const blockBottom = state.dropY + blockHeight;

  if (blockBottom >= topY) {
    const isStackLanding = state.stack.length > 0;
    const dynamicStackOverlap = Math.min(STACK_CONTACT_OVERLAP, Math.round(blockHeight * 0.14));
    const placedTop = topY - blockHeight + (isStackLanding ? dynamicStackOverlap : 0);
    let landingX = state.dropX;

    if (!isStackLanding) {
      const blockWidth = state.dropBlockWidth || activeBlock.offsetWidth;
      const { min, max } = getFirstBlockXBounds(blockWidth);
      landingX = Math.min(Math.max(state.dropX, min), max);
    }

    placeCurrentBlock(placedTop, landingX);
    spawnNextBlock();
    return;
  }

  if (state.dropBlockEl) {
    state.dropBlockEl.style.top = `${state.dropY}px`;
  }
}

function loop(ts) {
  if (!state.lastTs) {
    state.lastTs = ts;
  }
  const dt = (ts - state.lastTs) / 1000;
  state.lastTs = ts;

  updateSwing(dt);
  updateDrop(dt);
  requestAnimationFrame(loop);
}

goButton.addEventListener("click", handleDropClick);
window.addEventListener("resize", () => {
  state.platformTopY = getPlatformTop();
  activeDrop.style.left = `${state.towerCenterX + state.swingX}px`;
});

resetGame();
requestAnimationFrame(loop);
