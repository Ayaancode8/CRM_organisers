import { stalls, zones } from './stalls.js';

export const defaultFloor = { id: 'default', name: 'Fest Bazaar 2026' };
export const floorSize = { width: 660, height: 560 };
export const minimumPieceSize = { width: 20, height: 16 };
const legacyPieceSize = { width: 84, height: 56 };
const defaultPieceSizes = {
  food: { width: 38, height: 38 },
  grand: { width: 30, height: 36 },
  city: { width: 42, height: 30 },
  passage: { width: 36, height: 38 },
  landmark: { width: 52, height: 22 },
};

export const defaultPieceSize = type => defaultPieceSizes[type];

export function pieceDimensions(piece) {
  const { width, height } = piece;
  return Number.isInteger(width) && Number.isInteger(height) &&
    width >= minimumPieceSize.width && height >= minimumPieceSize.height &&
    width <= floorSize.width && height <= floorSize.height ? { width, height } : legacyPieceSize;
}

export const pieceTypes = [
  ...zones.map(({ id, shortName }) => ({ id, name: shortName })),
  { id: 'landmark', name: 'Landmark' },
];

const key = 'fest-bazaar-floor-maps-v1';
const selectionKey = 'fest-bazaar-active-floor';
const zoneIds = new Set(pieceTypes.map(({ id }) => id));
const defaultState = { active: defaultFloor.id, maps: [] };
const listeners = new Set();

function readState() {
  try {
    const value = JSON.parse(window.localStorage.getItem(key));
    if (!Array.isArray(value?.maps)) return defaultState;
    const maps = value.maps.filter(map => typeof map?.id === 'string' && map.id !== defaultFloor.id &&
      typeof map.name === 'string' && Array.isArray(map.pieces))
      .map(map => ({
        ...map,
        pieces: map.pieces.filter(piece => typeof piece?.id === 'string' && typeof piece.label === 'string' &&
          zoneIds.has(piece.type) && Number.isFinite(piece.x) && Number.isFinite(piece.y)),
      }));
    return { active: availableFloor(value.active, maps), maps };
  } catch { return defaultState; }
}

function availableFloor(id, maps) {
  return maps.some(map => map.id === id) ? id : defaultFloor.id;
}

function rememberedFloor(fallback) {
  try { return window.sessionStorage.getItem(selectionKey) || fallback; }
  catch { return fallback; }
}

function rememberFloor(id) {
  try { window.sessionStorage.setItem(selectionKey, id); }
  catch { /* Selection still works for the current page. */ }
}

let state = typeof window === 'undefined' ? defaultState : readState();
if (typeof window !== 'undefined') {
  state = { ...state, active: availableFloor(rememberedFloor(state.active), state.maps) };
  rememberFloor(state.active);
}
let inventory = buildInventory(state.maps);
let stallsById = new Map(inventory.map(stall => [stall.id, stall]));

export const getFloorMaps = () => state;

export function subscribeFloorMaps(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next) {
  if (next.active !== state.active) rememberFloor(next.active);
  state = next;
  inventory = buildInventory(next.maps);
  stallsById = new Map(inventory.map(stall => [stall.id, stall]));
  listeners.forEach(listener => listener());
}

function saveMaps(maps) {
  try { window.localStorage.setItem(key, JSON.stringify({ maps })); }
  catch { throw new Error('The browser could not save this map. Check that local storage is available.'); }
  publish({ active: availableFloor(state.active, maps), maps });
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    const { maps } = readState();
    publish({ active: availableFloor(state.active, maps), maps });
  });
}

export function selectFloor(id) {
  if (id === state.active || availableFloor(id, state.maps) !== id) return;
  publish({ ...state, active: id });
}

function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('');
}

function floorName(name, maps, exceptId) {
  const label = name.trim();
  if (!label || label.length > 50) throw new Error('Enter a name of up to 50 characters.');
  if ([defaultFloor, ...maps].some(map => map.id !== exceptId && map.name.toLowerCase() === label.toLowerCase())) {
    throw new Error('A floor map already uses that name.');
  }
  return label;
}

export function createFloor(name) {
  const { maps } = readState();
  const floor = { id: newId(), name: floorName(name, maps), pieces: [] };
  saveMaps([...maps, floor]);
}

function updateCustomFloor(id, update) {
  const { maps } = readState();
  const map = maps.find(entry => entry.id === id);
  if (!map) throw new Error('This floor map is no longer available.');
  const replacement = update(map, maps);
  saveMaps(maps.flatMap(entry => entry.id === id ? (replacement ? [replacement] : []) : [entry]));
  return replacement || map;
}

export function renameFloor(id, name) {
  return updateCustomFloor(id, (map, maps) => ({ ...map, name: floorName(name, maps, id) }));
}

export function deleteFloor(id) {
  return updateCustomFloor(id, () => null);
}

export function changeFloorPieces(id, modify) {
  updateCustomFloor(id, map => ({ ...map, pieces: modify(map.pieces) }));
}

export function makePiece(floorId, type, pieces) {
  const prefixes = { food: 'F', grand: 'G', city: 'C', passage: 'P', landmark: 'Landmark ' };
  const taken = new Set(pieces.map(piece => piece.label.toLowerCase()));
  let index = 1;
  while (taken.has((prefixes[type] + index).toLowerCase())) index++;
  const label = prefixes[type] + index;
  return { id: 'fm-' + floorId + '-' + newId() + '~' + label, label, type, ...defaultPieceSize(type) };
}

function buildInventory(maps) {
  return maps.flatMap(map => map.pieces.filter(piece => piece.type !== 'landmark')
    .map(piece => ({ id: piece.id, name: piece.label, floorId: map.id, floorName: map.name, z: piece.type, a: true })));
}

export const stallInventory = () => inventory;

export function describeStall(id, bookingZone = '') {
  const stock = Object.hasOwn(stalls, id) ? stalls[id] : undefined;
  if (stock) return { ...stock, name: id, floorName: '' };
  const custom = stallsById.get(id);
  if (custom) return custom;

  const mapStall = /^fm-[a-f0-9]{16}-[a-f0-9]{16}~(.+)$/.exec(id);
  if (!mapStall) return { name: id, floorName: '', z: '', a: false };
  const [zoneName, ...floor] = bookingZone.split(' · ');
  const zone = zones.find(entry => entry.apiName === zoneName);
  return { name: mapStall[1], floorName: floor.join(' · '), z: zone?.id || '', a: false };
}
