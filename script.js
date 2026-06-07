const goButton = document.querySelector(".btn-go");
const screen = document.querySelector(".game-screen");
const cameraRig = document.querySelector(".camera-rig");
const centerHouse = document.querySelector(".center-house");
const activeDrop = document.querySelector(".active-drop");
const activeBlock = document.querySelector(".active-block");
const rope = document.querySelector(".rope");
const towerLayer = document.querySelector(".tower-layer");
const wheelOverlay = document.querySelector(".wheel-overlay");
const wheelButton = document.querySelector(".wheel-button");
const wheelImage = document.querySelector(".wheel-image");
const wheelResult = document.querySelector(".wheel-result");
const DROP_START_Y = 6;
// Roof surface inside house1 image bounds (percentage of house height).
const PLATFORM_ROOF_RATIO = 0.09;
const STACK_CONTACT_OVERLAP = 11;
const STACK_MIN_OVERLAP_RATIO = 0.22;
const PLATFORM_X_CLAMP = 50;
const CAMERA_HEADROOM_RATIO = 0.34;
const CAMERA_SMOOTH = 7;
const CAMERA_RISE_MULTIPLIER = 1.12;
const SKY_COLOR_SHIFT_PX = 520;
const SKY_START_COLOR = [103, 177, 234];
const SKY_END_COLOR = [145, 198, 242];
const WHEEL_TRIGGER_EVERY = 3;
const WHEEL_SPIN_DURATION_MS = 3000;
const WHEEL_RESULT_DURATION_MS = 1200;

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
  basePlatformTopY: 0,
  lastTs: 0,
  swayTime: 0,
  swayAmplitude: 5.5,
  swaySpeed: 0.8,
  cameraOffsetY: 0,
  cameraTargetY: 0,
  craneOffsetY: 0,
  wheelActive: false,
  isWheelSpinning: false,
};

function getIdleSwayAngle() {
  return Math.sin(state.swayTime * state.swaySpeed * Math.PI * 2) * state.swayAmplitude;
}

function renderActiveDrop(baseY) {
  const swayAngle = state.isDropping ? 0 : getIdleSwayAngle();
  activeDrop.style.top = `${baseY - state.craneOffsetY}px`;
  activeDrop.style.transform = `translateX(-50%) rotate(${swayAngle}deg)`;
  activeBlock.style.transform = "rotate(0deg)";
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function mixColorChannel(from, to, t) {
  return Math.round(from + (to - from) * t);
}

function updateSkyColor() {
  const t = clamp(state.cameraOffsetY / SKY_COLOR_SHIFT_PX, 0, 1);
  const eased = t * t * (3 - 2 * t);
  const red = mixColorChannel(SKY_START_COLOR[0], SKY_END_COLOR[0], eased);
  const green = mixColorChannel(SKY_START_COLOR[1], SKY_END_COLOR[1], eased);
  const blue = mixColorChannel(SKY_START_COLOR[2], SKY_END_COLOR[2], eased);
  screen.style.setProperty("--sky-color", `rgb(${red}, ${green}, ${blue})`);
}

function applyCameraOffset() {
  screen.style.setProperty("--camera-y", `${state.cameraOffsetY}px`);
  cameraRig.style.transform = `translateY(${state.cameraOffsetY}px)`;
  updateSkyColor();
}

function measureBaseLayout() {
  const savedOffset = state.cameraOffsetY;
  state.cameraOffsetY = 0;
  applyCameraOffset();

  const screenRect = screen.getBoundingClientRect();
  const houseRect = centerHouse.getBoundingClientRect();
  state.towerCenterX = houseRect.left - screenRect.left + houseRect.width / 2;
  state.basePlatformTopY =
    houseRect.top - screenRect.top + houseRect.height * PLATFORM_ROOF_RATIO;

  state.cameraOffsetY = savedOffset;
  applyCameraOffset();
}

function getPlatformTop() {
  return state.basePlatformTopY;
}

function getBlockSize() {
  return activeBlock.getBoundingClientRect().height || 86;
}

function getStackTopY() {
  if (state.stack.length === 0) {
    return getPlatformTop();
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

function placeCurrentBlock(y, x = state.towerCenterX, width = state.dropBlockWidth || activeBlock.offsetWidth) {
  const placed = document.createElement("img");
  placed.className = "placed-block";
  placed.src = activeBlock.src;
  placed.style.width = `${width}px`;
  placed.style.left = `${x}px`;
  placed.style.top = `${y}px`;
  towerLayer.appendChild(placed);
  state.stack.push({
    y,
    x,
    width,
    src: placed.src,
    surfaceY: y + getBlockSurfaceInset(placed.src),
  });
}

function showWheel() {
  state.wheelActive = true;
  wheelOverlay.hidden = false;
  wheelResult.textContent = "Нажми, чтобы крутить";
  wheelImage.classList.remove("spinning");
}

function hideWheel() {
  state.wheelActive = false;
  wheelOverlay.hidden = true;
  state.isWheelSpinning = false;
}

function maybeTriggerWheel() {
  if (state.stack.length > 0 && state.stack.length % WHEEL_TRIGGER_EVERY === 0) {
    showWheel();
  }
}

function updateCameraTarget() {
  if (state.stack.length === 0) {
    state.cameraTargetY = 0;
    return;
  }
  const desiredTopY = screen.clientHeight * CAMERA_HEADROOM_RATIO;
  const stackTopY = getStackTopY();
  state.cameraTargetY = Math.max(0, desiredTopY - stackTopY) * CAMERA_RISE_MULTIPLIER;
}

function updateCamera(dt) {
  const blend = Math.min(1, dt * CAMERA_SMOOTH);
  state.cameraOffsetY += (state.cameraTargetY - state.cameraOffsetY) * blend;
  // Keep crane synced with camera so it stays at top.
  state.craneOffsetY = state.cameraOffsetY;
  applyCameraOffset();
}

function createFallingBlock() {
  const screenRect = screen.getBoundingClientRect();
  const blockRect = activeBlock.getBoundingClientRect();
  const blockWidth = activeBlock.offsetWidth;
  const blockHeight = activeBlock.offsetHeight;

  state.dropX = blockRect.left - screenRect.left + blockRect.width / 2;
  state.dropY = blockRect.top - screenRect.top - state.cameraOffsetY;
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
  state.dropY = 0;
  state.dropX = 0;
  state.dropVelocity = 0;
  state.dropBlockEl = null;
  state.isDropping = false;
  state.swayTime = 0;
  state.cameraOffsetY = 0;
  state.cameraTargetY = 0;
  state.craneOffsetY = 0;
  hideWheel();
  applyCameraOffset();
  setCurrentSprite();
  activeBlock.style.visibility = "visible";
  measureBaseLayout();
  renderActiveDrop(DROP_START_Y);
  activeDrop.style.left = `${state.towerCenterX}px`;
}

function handleDropClick() {
  if (state.wheelActive) {
    return;
  }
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
    const blockWidth = state.dropBlockWidth || activeBlock.offsetWidth;
    const dynamicStackOverlap = Math.min(STACK_CONTACT_OVERLAP, Math.round(blockHeight * 0.14));
    const placedTop = topY - blockHeight + (isStackLanding ? dynamicStackOverlap : 0);
    let landingX = state.dropX;

    if (isStackLanding) {
      const topBlock = state.stack[state.stack.length - 1];
      const halfSpan = (blockWidth + topBlock.width) / 2;
      const overlapPx = halfSpan - Math.abs(state.dropX - topBlock.x);
      const minOverlapPx = Math.max(10, Math.min(blockWidth, topBlock.width) * STACK_MIN_OVERLAP_RATIO);

      // If horizontal overlap is too small, treat it as a miss.
      if (overlapPx < minOverlapPx) {
        resetGame();
        return;
      }
    } else {
      const { min, max } = getFirstBlockXBounds(blockWidth);
      // Miss on the first block should also restart the game.
      if (state.dropX < min || state.dropX > max) {
        resetGame();
        return;
      }
      landingX = Math.min(Math.max(state.dropX, min), max);
    }

    placeCurrentBlock(placedTop, landingX, blockWidth);
    updateCameraTarget();
    spawnNextBlock();
    maybeTriggerWheel();
    return;
  }

  if (state.dropBlockEl) {
    state.dropBlockEl.style.top = `${state.dropY}px`;
  }
}

function handleWheelSpin() {
  if (!state.wheelActive || state.isWheelSpinning) {
    return;
  }

  state.isWheelSpinning = true;
  wheelResult.textContent = "Крутится...";
  wheelImage.classList.remove("spinning");
  void wheelImage.offsetWidth;
  wheelImage.classList.add("spinning");

  setTimeout(() => {
    wheelResult.textContent = "Выпало: x3";
    setTimeout(() => {
      hideWheel();
    }, WHEEL_RESULT_DURATION_MS);
  }, WHEEL_SPIN_DURATION_MS);
}

function loop(ts) {
  if (!state.lastTs) {
    state.lastTs = ts;
  }
  const dt = (ts - state.lastTs) / 1000;
  state.lastTs = ts;

  updateSwing(dt);
  updateDrop(dt);
  updateCamera(dt);
  requestAnimationFrame(loop);
}

goButton.addEventListener("click", handleDropClick);
wheelButton.addEventListener("click", handleWheelSpin);
window.addEventListener("resize", () => {
  measureBaseLayout();
  updateCameraTarget();
  activeDrop.style.left = `${state.towerCenterX + state.swingX}px`;
});

resetGame();
requestAnimationFrame(loop);
