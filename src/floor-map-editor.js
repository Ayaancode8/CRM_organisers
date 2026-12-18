import {
  changeFloorPieces, defaultFloor, defaultPieceSize, floorSize, getFloorMaps, makePiece, minimumPieceSize, pieceDimensions,
} from './lib/floor-maps.js';

const step = 10;
const directions = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function position(x, y, size) {
  return {
    x: clamp(x, 0, floorSize.width - size.width),
    y: clamp(y, 0, floorSize.height - size.height),
  };
}

function hasRoom(pieces, rect, ignoreId) {
  return rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= floorSize.width && rect.y + rect.height <= floorSize.height &&
    !pieces.some(piece => {
      const size = pieceDimensions(piece);
      return piece.id !== ignoreId && piece.x < rect.x + rect.width && piece.x + size.width > rect.x &&
        piece.y < rect.y + rect.height && piece.y + size.height > rect.y;
    });
}

function firstSpace(pieces, size) {
  const row = Math.ceil((size.height + step) / step) * step;
  const column = Math.ceil((size.width + step) / step) * step;
  for (let y = 10; y <= floorSize.height - size.height; y += row) {
    for (let x = 10; x <= floorSize.width - size.width; x += column) {
      if (hasRoom(pieces, { x, y, ...size })) return { x, y };
    }
  }
  for (let y = 0; y <= floorSize.height - size.height; y += step) {
    for (let x = 0; x <= floorSize.width - size.width; x += step) {
      if (hasRoom(pieces, { x, y, ...size })) return { x, y };
    }
  }
}

function resizeFromEdge(rect, edge, dx, dy) {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const x = edge.includes('left') ? clamp(rect.x + dx, 0, right - minimumPieceSize.width) : rect.x;
  const y = edge.includes('top') ? clamp(rect.y + dy, 0, bottom - minimumPieceSize.height) : rect.y;
  const endX = edge.includes('right') ? clamp(right + dx, x + minimumPieceSize.width, floorSize.width) : right;
  const endY = edge.includes('bottom') ? clamp(bottom + dy, y + minimumPieceSize.height, floorSize.height) : bottom;
  return { x, y, width: endX - x, height: endY - y };
}

function edgeAt(pointer, rect) {
  if (pointer.pointerType !== 'mouse') return;
  const threshold = Math.min(5, rect.width / 4, rect.height / 4);
  const near = distance => distance >= 0 && distance <= threshold;
  const x = near(pointer.clientX - rect.left) ? 'left' : near(rect.right - pointer.clientX) ? 'right' : '';
  const y = near(pointer.clientY - rect.top) ? 'top' : near(rect.bottom - pointer.clientY) ? 'bottom' : '';
  return y && x ? y + '-' + x : y || x;
}

const resizeCursors = {
  left: 'ew-resize', right: 'ew-resize', top: 'ns-resize', bottom: 'ns-resize',
  'top-left': 'nwse-resize', 'bottom-right': 'nwse-resize',
  'top-right': 'nesw-resize', 'bottom-left': 'nesw-resize',
};

function setRect(element, { x, y, width, height }) {
  element.style.left = x + 'px';
  element.style.top = y + 'px';
  element.style.width = width + 'px';
  element.style.height = height + 'px';
}

export function initFloorMapEditor({ refresh, canRemoveStall, statusFor, statusLabel }) {
  const $ = id => document.getElementById(id);
  const mapView = $('view-map');
  const viewport = $('map-viewport');
  const canvas = $('floor-map');
  const layer = $('custom-floor-pieces');
  const resizeHandles = $('floor-resize-handles');
  const inspector = $('floor-item-inspector');
  const details = $('floor-editor-details');
  const labelInput = $('floor-item-label');
  const widthInput = $('floor-item-width');
  const heightInput = $('floor-item-height');
  const editorError = $('floor-editor-error');
  const editorStatus = $('floor-editor-status');
  const currentFloor = () => getFloorMaps().maps.find(map => map.id === getFloorMaps().active);
  let editing = false;
  let selectedId;
  let fieldId;
  let fieldSize;
  let activeId;
  let renderedPieces;
  let renderedEditing;
  let drag;
  let resizing;
  let skipClick = false;

  function report(value = '') {
    editorError.textContent = value;
    editorError.hidden = !value;
    details.hidden = inspector.hidden && !value;
  }

  const pieceElement = id => [...layer.children].find(element => element.dataset.floorPiece === id);
  const focusPiece = id => pieceElement(id)?.focus({ preventScroll: true });

  function syncInspector(pieces) {
    const selected = pieces.find(piece => piece.id === selectedId);
    inspector.hidden = !editing || !selected;
    details.hidden = inspector.hidden && editorError.hidden;
    resizeHandles.hidden = !editing || !selected;
    $('remove-floor-item').disabled = !selected || !(selected.type === 'landmark' || canRemoveStall(selected.id));
    if (selected?.id !== fieldId) {
      labelInput.value = selected?.label || '';
      fieldId = selected?.id;
      fieldSize = undefined;
    }
    if (selected) {
      const size = pieceDimensions(selected);
      widthInput.max = String(floorSize.width - selected.x);
      heightInput.max = String(floorSize.height - selected.y);
      if (size.width !== fieldSize?.width || size.height !== fieldSize?.height) {
        widthInput.value = String(size.width);
        heightInput.value = String(size.height);
        fieldSize = size;
      }
      if (!resizing && !drag?.moving) setRect(resizeHandles, { ...selected, ...size });
    }
    for (const element of layer.children) {
      if (editing) element.setAttribute('aria-pressed', String(element.dataset.floorPiece === selectedId));
      else element.removeAttribute('aria-pressed');
    }
  }

  function buildPiece(piece) {
    const landmark = piece.type === 'landmark';
    const element = document.createElement(landmark && !editing ? 'span' : 'button');
    if (element instanceof HTMLButtonElement) element.type = 'button';
    element.className = landmark ? 'map-landmark custom-floor-piece' : 'map-stall custom-floor-piece';
    const label = document.createElement('span');
    label.className = 'floor-piece-label';
    label.textContent = piece.label;
    element.append(label);
    element.title = piece.label;
    setRect(element, { ...piece, ...pieceDimensions(piece) });
    element.dataset.floorPiece = piece.id;
    element.dataset.zone = piece.type;
    if (editing) element.setAttribute('aria-describedby', 'floor-keyboard-help');
    else if (!landmark) {
      element.dataset.action = 'stall';
      element.dataset.stall = piece.id;
      element.dataset.layoutStall = piece.id;
    }
    return element;
  }

  function render() {
    const floor = currentFloor();
    const id = floor?.id || defaultFloor.id;
    const pieces = floor?.pieces || [];
    if (id !== activeId) {
      clearDrag();
      clearResize();
      activeId = id;
      editing = Boolean(floor && !pieces.length);
      selectedId = undefined;
      fieldId = undefined;
      viewport.scrollTo(0, 0);
      report();
    }
    viewport.classList.toggle('is-custom-floor', Boolean(floor));
    viewport.classList.toggle('is-editing-floor', editing);
    $('default-floor-pieces').hidden = Boolean(floor);
    layer.hidden = !floor;
    $('floor-view-tools').hidden = !floor;
    $('floor-map-legend').hidden = editing;
    $('map-index').hidden = editing;
    $('floor-editor').hidden = !editing;
    $('floor-empty').hidden = !floor || pieces.length !== 0;
    $('floor-empty-description').textContent = editing ? 'Drag a stall or landmark here to start.' : 'Use Edit layout to place stalls and landmarks.';
    $('floor-edit-label').textContent = editing ? 'Done editing' : 'Edit layout';
    const count = pieces.filter(piece => piece.type !== 'landmark').length;
    $('floor-plan-summary').textContent = floor ? count + (count === 1 ? ' stall' : ' stalls') + ' on this map' : 'Original venue layout';

    if (floor && (renderedPieces !== pieces || renderedEditing !== editing)) {
      if (renderedPieces !== pieces) {
        clearDrag();
        clearResize();
      }
      const focusedId = layer.contains(document.activeElement) ? document.activeElement.dataset.floorPiece : undefined;
      layer.replaceChildren(...pieces.map(buildPiece));
      renderedPieces = pieces;
      renderedEditing = editing;
      if (focusedId) focusPiece(focusedId);
    }
    if (!floor && layer.childElementCount) {
      layer.replaceChildren();
      renderedPieces = undefined;
    }
    for (const [index, element] of [...layer.children].entries()) {
      const piece = pieces[index];
      if (piece.type === 'landmark') {
        if (editing) element.setAttribute('aria-label', 'Landmark ' + piece.label);
        continue;
      }
      element.dataset.status = statusFor(piece.id);
      element.setAttribute('aria-label', 'Stall ' + piece.label + ', ' + statusLabel(piece.id));
    }
    syncInspector(pieces);
  }

  function setEditing(value) {
    if (value && !currentFloor()) return;
    clearDrag();
    clearResize();
    activeId = getFloorMaps().active;
    editing = value;
    selectedId = undefined;
    report();
    refresh();
  }

  function add(type, point) {
    const floor = currentFloor();
    if (!editing || !floor) return;
    try {
      changeFloorPieces(floor.id, pieces => {
        const piece = makePiece(floor.id, type, pieces);
        const coordinates = point || firstSpace(pieces, piece);
        if (!coordinates) throw new Error('There is no room for another item on this map.');
        const placed = { ...piece, ...coordinates };
        if (!hasRoom(pieces, placed)) throw new Error('Choose an open area of the plan.');
        selectedId = piece.id;
        editorStatus.textContent = piece.label + ' added to the plan.';
        return [...pieces, placed];
      });
      report();
      focusPiece(selectedId);
    } catch (error) { report(error.message); }
  }

  function move(id, point) {
    const floor = currentFloor();
    if (!editing || !floor) return;
    try {
      changeFloorPieces(floor.id, pieces => {
        const piece = pieces.find(entry => entry.id === id);
        if (!piece) throw new Error('This tile is no longer on the plan.');
        if (!hasRoom(pieces, { ...point, ...pieceDimensions(piece) }, id)) throw new Error('Choose an open area of the plan.');
        selectedId = id;
        editorStatus.textContent = 'Item moved to ' + point.x + ' from the left and ' + point.y + ' from the top of the plan.';
        return pieces.map(piece => piece.id === id ? { ...piece, ...point } : piece);
      });
      report();
      focusPiece(id);
    } catch (error) { report(error.message); }
  }

  function resize(id, changes) {
    const floor = currentFloor();
    if (!editing || !floor) return;
    try {
      changeFloorPieces(floor.id, pieces => {
        const piece = pieces.find(entry => entry.id === id);
        if (!piece) throw new Error('This tile is no longer on the plan.');
        const updated = { ...piece, ...changes };
        if (!hasRoom(pieces, updated, id)) throw new Error('The tile must fit inside the plan without overlapping another item.');
        selectedId = id;
        editorStatus.textContent = updated.label + ' resized to ' + updated.width + ' by ' + updated.height + '.';
        return pieces.map(entry => entry.id === id ? updated : entry);
      });
      fieldSize = undefined;
      syncInspector(currentFloor().pieces);
      report();
    } catch (error) { report(error.message); }
  }

  $('floor-size-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!selectedId) return;
    resize(selectedId, { width: Number(widthInput.value), height: Number(heightInput.value) });
  });

  $('reset-floor-item-size').addEventListener('click', () => {
    const piece = currentFloor()?.pieces.find(entry => entry.id === selectedId);
    if (piece) resize(piece.id, defaultPieceSize(piece.type));
  });

  function remove() {
    const floor = currentFloor();
    const piece = floor?.pieces.find(entry => entry.id === selectedId);
    if (!editing || !piece || (piece.type !== 'landmark' && !canRemoveStall(piece.id))) return;
    try {
      changeFloorPieces(floor.id, pieces => pieces.filter(entry => entry.id !== piece.id));
      selectedId = undefined;
      report();
      editorStatus.textContent = piece.label + ' removed from the plan.';
      $('floor-palette').querySelector('button').focus({ preventScroll: true });
    } catch (error) { report(error.message); }
  }

  $('floor-item-form').addEventListener('submit', event => {
    event.preventDefault();
    const floor = currentFloor();
    if (!editing || !floor || !selectedId) return;
    const label = labelInput.value.trim();
    if (!label) { report('Enter a label for this item.'); return; }
    try {
      changeFloorPieces(floor.id, pieces => {
        const duplicate = pieces.some(piece => piece.id !== selectedId && piece.label.toLowerCase() === label.toLowerCase());
        if (duplicate) throw new Error('That label is already used on this floor map.');
        return pieces.map(piece => piece.id === selectedId ? { ...piece, label } : piece);
      });
      labelInput.value = label;
      editorStatus.textContent = 'Item renamed to ' + label + '.';
      report();
    } catch (error) { report(error.message); }
  });

  mapView.addEventListener('click', event => {
    if (!editing) return;
    const grip = event.target.closest('[data-resize-edge]');
    if (grip && event.detail === 0) {
      const edge = grip.dataset.resizeEdge;
      (edge === 'top' || edge === 'bottom' ? heightInput : widthInput).focus();
      return;
    }
    const palette = event.target.closest('[data-floor-type]');
    const placed = event.target.closest('[data-floor-piece]');
    if (!palette && !placed) return;
    if (skipClick) {
      skipClick = false;
      return;
    }
    if (palette) add(palette.dataset.floorType);
    else {
      selectedId = placed.dataset.floorPiece;
      report();
      syncInspector(currentFloor().pieces);
    }
  });

  layer.addEventListener('keydown', event => {
    if (!editing || !Object.hasOwn(directions, event.key)) return;
    const piece = currentFloor()?.pieces.find(entry => entry.id === event.target.dataset.floorPiece);
    if (!piece) return;
    event.preventDefault();
    const [x, y] = directions[event.key];
    move(piece.id, position(piece.x + x * step, piece.y + y * step, pieceDimensions(piece)));
  });

  function canvasPoint(event, rect) {
    const bounds = viewport.getBoundingClientRect();
    const inside = event.clientX >= Math.max(rect.left, bounds.left) && event.clientX <= Math.min(rect.right, bounds.right) &&
      event.clientY >= Math.max(rect.top, bounds.top) && event.clientY <= Math.min(rect.bottom, bounds.bottom);
    const scale = rect.width / floorSize.width;
    const point = position((event.clientX - rect.left) / scale - drag.offsetX, (event.clientY - rect.top) / scale - drag.offsetY, drag.size);
    return { ...point, scale, inside };
  }

  function previewDrag() {
    drag.frame = undefined;
    const event = drag.latestPointer;
    const rect = canvas.getBoundingClientRect();
    const { x, y, scale, inside } = canvasPoint(event, rect);
    const valid = inside && hasRoom(currentFloor().pieces, { x, y, ...drag.size }, drag.id);
    if (drag.id) {
      const transform = 'translate3d(' + (x - drag.originX) + 'px, ' + (y - drag.originY) + 'px, 0)';
      const tile = drag.source;
      tile.style.transform = transform;
      tile.toggleAttribute('data-drag-invalid', !valid);
      if (selectedId === drag.id) resizeHandles.style.transform = transform;
      return;
    }
    const preview = drag.ghost;
    const left = inside ? rect.left + x * scale : event.clientX - drag.offsetX * scale;
    const top = inside ? rect.top + y * scale : event.clientY - drag.offsetY * scale;
    preview.style.setProperty('--map-scale', scale);
    preview.style.transform = 'translate3d(' + left + 'px, ' + top + 'px, 0) scale(' + scale + ')';
    preview.hidden = false;
    preview.toggleAttribute('data-drag-invalid', inside && !valid);
    viewport.classList.toggle('has-floor-drop', valid);
  }

  function clearDrag() {
    if (!drag) return;
    if (drag.frame !== undefined) cancelAnimationFrame(drag.frame);
    if (drag.id) {
      drag.source.style.removeProperty('transform');
      drag.source.removeAttribute('data-floor-dragging');
      drag.source.removeAttribute('data-drag-invalid');
      resizeHandles.style.removeProperty('transform');
      resizeHandles.removeAttribute('data-floor-dragging');
    }
    drag.ghost?.remove();
    viewport.classList.remove('has-floor-drop');
    drag = undefined;
  }

  function clearResize() {
    if (!resizing) return;
    const id = resizing.id;
    resizing = undefined;
    const piece = currentFloor()?.pieces.find(entry => entry.id === id);
    const element = pieceElement(id);
    if (!piece || !element) return;
    const rect = { ...piece, ...pieceDimensions(piece) };
    setRect(element, rect);
    setRect(resizeHandles, rect);
    delete element.dataset.resizeInvalid;
  }

  mapView.addEventListener('pointerdown', event => {
    if (!editing || !event.isPrimary || event.button !== 0) return;
    const target = event.target.closest('[data-floor-type], [data-floor-piece], [data-resize-edge]');
    if (!target) return;
    const grip = target.dataset.resizeEdge;
    const piece = currentFloor()?.pieces.find(entry => entry.id === (grip ? selectedId : target.dataset.floorPiece));
    const rect = target.getBoundingClientRect();
    const edge = piece && (grip || edgeAt(event, rect));
    const size = piece ? pieceDimensions(piece) : defaultPieceSize(target.dataset.floorType);
    if (edge) {
      selectedId = piece.id;
      syncInspector(currentFloor().pieces);
      resizing = { id: piece.id, edge, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
        initial: { x: piece.x, y: piece.y, ...size } };
      target.setPointerCapture(event.pointerId);
      return;
    }
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      id: piece?.id,
      source: target,
      originX: piece?.x,
      originY: piece?.y,
      type: piece?.type || target.dataset.floorType,
      label: piece?.label || target.textContent.trim(),
      size,
      offsetX: piece ? (event.clientX - rect.left) * size.width / rect.width : size.width / 2,
      offsetY: piece ? (event.clientY - rect.top) * size.height / rect.height : size.height / 2,
    };
    target.setPointerCapture(event.pointerId);
  });

  mapView.addEventListener('pointermove', event => {
    if (resizing?.pointerId === event.pointerId) {
      const scale = canvas.getBoundingClientRect().width / floorSize.width;
      const dx = Math.round((event.clientX - resizing.startX) / scale);
      const dy = Math.round((event.clientY - resizing.startY) / scale);
      const candidate = resizeFromEdge(resizing.initial, resizing.edge, dx, dy);
      const element = pieceElement(resizing.id);
      if (!element) return;
      resizing.candidate = candidate;
      setRect(element, candidate);
      setRect(resizeHandles, candidate);
      element.toggleAttribute('data-resize-invalid', !hasRoom(currentFloor().pieces, candidate, resizing.id));
      return;
    }
    if (!drag || drag.pointerId !== event.pointerId) {
      const tile = editing && event.target.closest('[data-floor-piece]');
      if (tile) {
        const edge = edgeAt(event, tile.getBoundingClientRect());
        tile.style.cursor = resizeCursors[edge] || '';
      }
      return;
    }
    if (!drag.moving) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 3) return;
      drag.moving = true;
      if (drag.id) {
        drag.source.style.removeProperty('cursor');
        drag.source.setAttribute('data-floor-dragging', '');
        if (selectedId === drag.id) resizeHandles.setAttribute('data-floor-dragging', '');
      } else {
        drag.ghost = document.createElement('span');
        drag.ghost.className = 'floor-drag-preview custom-floor-piece ' + (drag.type === 'landmark' ? 'map-landmark' : 'map-stall');
        drag.ghost.dataset.zone = drag.type;
        drag.ghost.textContent = drag.label;
        drag.ghost.hidden = true;
        drag.ghost.setAttribute('aria-hidden', 'true');
        setRect(drag.ghost, { x: 0, y: 0, ...drag.size });
        document.body.append(drag.ghost);
      }
    }
    drag.latestPointer = event;
    if (drag.frame === undefined) drag.frame = requestAnimationFrame(previewDrag);
  });

  mapView.addEventListener('pointerup', event => {
    if (resizing?.pointerId === event.pointerId) {
      const { id, candidate } = resizing;
      clearResize();
      if (candidate) resize(id, candidate);
      return;
    }
    if (!drag || drag.pointerId !== event.pointerId) return;
    const { id, type, moving } = drag;
    const point = moving && canvasPoint(event, canvas.getBoundingClientRect());
    if (moving) {
      skipClick = true;
      setTimeout(() => { skipClick = false; }, 0);
    }
    clearDrag();
    if (point?.inside) {
      const destination = { x: Math.round(point.x), y: Math.round(point.y) };
      if (id) move(id, destination);
      else add(type, destination);
    }
  });

  mapView.addEventListener('pointercancel', () => {
    clearDrag();
    clearResize();
  });
  return { render, setEditing, remove, currentFloor, isEditing: () => editing };
}
