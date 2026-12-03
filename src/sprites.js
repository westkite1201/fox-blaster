// High-Craft 2.5D Pixel Art Asset Loader & Silhouette Flash Generator

const ASSET_MANIFEST = {
  fox_red: './assets/fox_red.png',
  fox_arctic: './assets/fox_arctic.png',
  fox_sakura: './assets/fox_sakura.png',
  fox_starlight: './assets/fox_starlight.png',
  wpn_t1: './assets/wpn_t1.png',
  wpn_t2: './assets/wpn_t2.png',
  wpn_t3: './assets/wpn_t3.png',
  wpn_t4: './assets/wpn_t4.png',
  wpn_t5: './assets/wpn_t5.png',
  wpn_t6: './assets/wpn_t6.png',
  wpn_t7: './assets/wpn_t7.png',
  wpn_t8: './assets/wpn_t8.png',
  wpn_t9: './assets/wpn_t9.png',
  wpn_t10: './assets/wpn_t10.png',
  chip_split: './assets/chip_split.png',
  chip_foxfire: './assets/chip_foxfire.png',
  chip_chain: './assets/chip_chain.png',
  chip_haste: './assets/chip_haste.png',
  slot_coin: './assets/slot_coin.png',
  slot_star: './assets/slot_star.png',
  obs_zombie: './assets/obs_zombie.png',
  obs_slime: './assets/obs_slime.png',
  obs_skeleton: './assets/obs_skeleton.png',
  obs_imp: './assets/obs_imp.png',
  obs_chest: './assets/obs_chest.png',
  obs_king: './assets/obs_king.png',
  obs_tree: './assets/obs_tree.png',
  obs_rock: './assets/obs_rock.png',
  obs_gemtree: './assets/obs_gemtree.png',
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
  return images.get(key) || images.get('obs_zombie') || null;
}
