// ASTRA DRIFT — tuning constants. One place for every number the game
// balances on, so a tweak here never means hunting through the renderer.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;
export const STEP = 1 / 60;
export const DEFAULT_SEED = 20261204;
export const BEST_KEY = 'astra-drift-best';

// The star at the middle of the system pulls the ship gently inward.
export const STAR_RADIUS = 92;
export const GRAVITY = 24000;
export const GRAVITY_MAX = 260;

// The survey ship: a light hull with visible drift, not a car in space.
export const SHIP_THRUST = 175;
export const SHIP_MAX_SPEED = 430;
export const SHIP_DRAG = 0.1;
export const SHIP_RADIUS = 13;

// Fuel is the route decision: thrust spends it, coasting is free.
export const FUEL_MAX = 100;
export const FUEL_DRAIN = 4.2;
export const FUEL_SCAN_COST = 0;

// Reaching things: scan a planet up close, scoop a node by flying over it,
// dock slow at Haven Station to buy fuel back.
export const SCAN_RANGE = 300;
export const COLLECT_RADIUS = 48;
export const DOCK_RADIUS = 120;
export const DOCK_MAX_SPEED = 100;
export const REFUEL_COST = 25;
export const REFUEL_AMOUNT = 100;

// What a unit of each resource is worth when it is scooped up.
export const RESOURCE_VALUE = { ore: 15, ice: 12, crystal: 40, relic: 60 };
export const ANOMALY_VALUE = 90;

// The mission: survey all eight planets, then come home rich or not at all.
export const PLANET_COUNT = 8;
export const WIN_BONUS_PER_CREDIT = 1;
