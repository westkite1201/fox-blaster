// High-Craft 2.5D Pixel Art Asset Loader & Silhouette Flash Generator

const ASSET_MANIFEST = {
  bg_forest: './assets/bg_forest.jpg',
  bg_snow: './assets/bg_snow.jpg',
  fox_red: './assets/fox_red.png',
  fox_arctic: './assets/fox_arctic.png',
  fox_sakura: './assets/fox_sakura.png',
  fox_starlight: './assets/fox_starlight.png',
  fox_honey: './assets/fox_honey.png',
  wpn_blaster: './assets/wpn_blaster.png',
  wpn_smg: './assets/wpn_smg.png',
  wpn_rocket: './assets/wpn_rocket.png',
  wpn_nova: './assets/wpn_nova.png',
  chip_split: './assets/chip_split.png',
  chip_foxfire: './assets/chip_foxfire.png',
  chip_chain: './assets/chip_chain.png',
  chip_haste: './assets/chip_haste.png',
  obs_stump: './assets/obs_stump.png',
  obs_crystal: './assets/obs_crystal.png',
  obs_chest: './assets/obs_chest.png',
  obs_golem: './assets/obs_golem.png',
};

const images = new Map();
const flashCanvases = new Map();

function loadOne(key, src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      images.set(key, img);
      if (key.startsWith('obs_')) {
        flashCanvases.set(key, makeWhiteFlash(img));
      }
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

function makeWhiteFlash(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#fff9e6';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

export async function preloadAllAssets() {
  const tasks = Object.entries(ASSET_MANIFEST).map(([k, src]) => loadOne(k, src));
  await Promise.all(tasks);
}

export function getAsset(key) {
  return images.get(key) || null;
}

export function getAssetURL(key) {
  return ASSET_MANIFEST[key] || '';
}

export function getObstacleAsset(kind, isFlash = false) {
  const key = `obs_${kind}`;
  if (isFlash && flashCanvases.has(key)) return flashCanvases.get(key);
  return images.get(key) || images.get('obs_stump') || null;
}
