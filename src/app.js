import { capacity, stalls, zones, zoneStalls } from './lib/stalls.js';
import { createFloor, defaultFloor, deleteFloor, describeStall, getFloorMaps, renameFloor, selectFloor, stallInventory, subscribeFloorMaps } from './lib/floor-maps.js';
import { initFloorMapEditor } from './floor-map-editor.js';

const $ = (id) => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const money = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' });
const calendar = new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', weekday: 'short', month: 'short', day: 'numeric' });
const pkr = (value) => 'PKR ' + money.format(value || 0);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const url = (resource, id) => '/api/' + resource + '/' + encodeURIComponent(id);
const stallInfo = (id) => describeStall(id, booked.get(id)?.zone || '');
const stallName = (id) => stallInfo(id).name;
const zoneFor = (id) => zones.find((zone) => zone.id === stallInfo(id).z);
const stallLocation = (id, zone) => [zone, stallInfo(id).floorName].filter(Boolean).join(' · ');
const paymentNames = { cleared: 'Cleared', partial: 'Partial', pending: 'Pending' };
const operatorPin = document.body.dataset.operatorPin;
const adminPin = document.body.dataset.adminPin;
const preview = !operatorPin && !adminPin;
const sessionKey = 'fest-bazaar-role';
const storedRole = sessionStorage.getItem(sessionKey);
let role = preview ? 'preview' : storedRole === 'admin' && adminPin ? 'admin' : storedRole === 'operator' && operatorPin ? 'operator' : '';
let adminAccess = false;
let view = 'dashboard';
let bookings = [];
let booked = new Map();
let disabled = new Set();
let financials;
let archives = [];
let connection = preview ? 'preview' : 'loading';
let hasData = false;
let syncTask;
let revision = 0;
let financeRevision = 0;
let busy = false;
let timer;
let previousFocus;
let resetBackup = false;

const live = () => Boolean(role && !preview && connection === 'online');
const admin = () => live() && role === 'admin';
const stallStatus = (id) => booked.has(id) ? 'booked' : !stallInfo(id).a || disabled.has(id) ? 'unavailable' : 'available';
const statusLabel = (id) => ({ available: hasData ? 'Available' : 'Unverified', booked: 'Booked', unavailable: 'Unavailable' })[stallStatus(id)];
const button = (label, action, attrs = '', variant = 'outline') =>
  '<button type="button" class="ui-button ui-' + variant + '" data-action="' + action + '" ' + attrs + '>' + label + '</button>';

async function request(path, method = 'GET', data) {
  const options = { method, cache: 'no-store', signal: AbortSignal.timeout(9000) };
  if (data instanceof FormData) options.body = data;
  else if (data !== undefined) {
    options.body = JSON.stringify(data);
    options.headers = { 'Content-Type': 'application/json' };
  }
  let response;
  let result;
  try {
    response = await fetch(path, options);
    result = await response.json();
  } catch {
    throw new Error('The server could not be reached. Try refreshing the workspace.');
  }
  if (!response.ok || result.success === false || result.error) {
    const error = new Error(response.ok && result.error ? result.error : 'The server could not complete this request.');
    error.bookings = result.bookings;
    throw error;
  }
  return result;
}

function setConnection(state) {
  connection = state;
  $('connection-dot').dataset.status = state;
  text('connection-label', { loading: 'Connecting', online: 'Synced', offline: 'Offline', preview: 'Preview mode' }[state]);
  setPermissions();
}

function setBookings(records) {
  bookings = records;
  booked = new Map(records.map((booking) => [booking.stall, booking]));
}

async function sync() {
  if (!role || preview || busy) return;
  if (syncTask) return syncTask;
  const current = revision;
  syncTask = (async () => {
    try {
      const [records, availability] = await Promise.all([request('/api/bookings'), request('/api/disabled-stalls')]);
      if (!Array.isArray(records.bookings) || !Array.isArray(availability.disabled)) throw new Error('Unexpected availability response');
      if (current !== revision) return;
      setBookings(records.bookings);
      disabled = new Set(availability.disabled);
      hasData = true;
      setConnection('online');
    } catch {
      if (current !== revision) return;
      setConnection('offline');
    }
    refresh();
  })();
  try { await syncTask; } finally { syncTask = undefined; }
}

function message(id, value = '') {
  text(id, value);
  $(id).hidden = !value;
}

function notify(value) {
  message('toast', value);
  clearTimeout(timer);
  timer = setTimeout(() => message('toast'), 4200);
}

async function write(trigger, task, { errorId = 'dialog-error', isAdmin = false } = {}) {
  if (trigger.disabled || busy || !(isAdmin ? admin() : live())) return;
  trigger.disabled = true;
  trigger.setAttribute('aria-busy', 'true');
  busy = true;
  revision++;
  financeRevision++;
  if (errorId) message(errorId);
  try { await task(); }
  catch (error) {
    if (Array.isArray(error.bookings)) {
      setBookings(error.bookings);
      refresh();
    }
    if (errorId && (errorId !== 'dialog-error' || $('work-dialog').open)) message(errorId, error.message);
    else notify(error.message);
  } finally {
    busy = false;
    trigger.removeAttribute('aria-busy');
    trigger.disabled = false;
    setPermissions();
    if (syncTask) await syncTask;
    await sync();
  }
}

const views = { home: 'dashboard', map: 'map', bookings: 'bookings', reminders: 'reminders', admin: 'admin' };
function navigate(moveFocus = false) {
  const [page, query] = location.hash.slice(1).split('?');
  if (!role || page === 'main-content') return;
  const next = Object.hasOwn(views, page) ? views[page] : 'dashboard';
  if (next === 'admin' && role === 'operator') {
    if (adminPin) openAccess(true);
    else {
      notify('An admin PIN has not been configured.');
      history.replaceState(null, '', '#home');
      navigate(true);
    }
    return;
  }
  const changed = view !== next;
  if (changed && view === 'map' && floorEditor.isEditing()) floorEditor.setEditing(false);
  view = next;
  document.querySelectorAll('.view').forEach((section) => { section.hidden = section.id !== 'view-' + view; });
  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === view) {
      link.setAttribute('aria-current', 'page');
      text('current-view', link.textContent.trim());
    } else link.removeAttribute('aria-current');
  });
  if (view === 'map') {
    const zone = new URLSearchParams(query).get('zone');
    $('map-zone').value = zones.some((entry) => entry.id === zone) ? zone : '';
    if (changed || zone) $('stall-search').value = '';
    resizeMap();
  }
  refresh();
  if (view === 'admin' && role === 'admin') void loadFinance();
  if (moveFocus && changed) {
    window.scrollTo(0, 0);
    $('heading-' + view).focus({ preventScroll: true });
  }
}

function openAccess(adminOnly = false) {
  adminAccess = adminOnly;
  const dialog = $('access-dialog');
  const form = $('access-form');
  form.reset();
  message('access-error');
  text('access-title', adminOnly ? 'Finance & admin' : 'Fest Bazaar');
  text('access-description', adminOnly ? 'Enter the admin PIN to open event finances.' : 'Enter your workspace PIN to continue.');
  $('cancel-access').hidden = !adminOnly;
  if (!dialog.open) dialog.showModal();
  form.elements.pin.focus();
}

function cancelAccess() {
  if (!adminAccess) return;
  $('access-dialog').close();
  const current = Object.keys(views).find((page) => views[page] === view) || 'home';
  history.replaceState(null, '', '#' + current);
  $('heading-' + view).focus();
}

$('access-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.pin;
  const next = adminPin && input.value === adminPin ? 'admin' : !adminAccess && operatorPin && input.value === operatorPin ? 'operator' : '';
  if (!next) {
    message('access-error', 'That PIN did not match. Try again.');
    input.select();
    return;
  }
  role = next;
  sessionStorage.setItem(sessionKey, role);
  $('workspace').inert = false;
  $('access-dialog').close();
  navigate(true);
  void sync();
});
$('access-dialog').addEventListener('cancel', (event) => { event.preventDefault(); cancelAccess(); });

function logout() {
  if (busy) return;
  sessionStorage.removeItem(sessionKey);
  role = '';
  if (floorEditor.isEditing()) floorEditor.setEditing(false);
  revision++;
  financeRevision++;
  hasData = false;
  setBookings([]);
  disabled.clear();
  financials = undefined;
  archives = [];
  view = 'dashboard';
  history.replaceState(null, '', '#home');
  setConnection('loading');
  $('workspace').inert = true;
  openAccess();
}

function refresh() {
  const total = (key) => bookings.reduce((sum, entry) => sum + Number(entry[key] || 0), 0);
  const expected = total('total');
  const collected = total('paid');
  const outstanding = total('due');
  const custom = stallInventory();
  const standard = Object.keys(stalls);
  const ids = [...standard, ...custom.map(stall => stall.id)];
  const outsideInventory = new Set(bookings.filter(entry => !stallInfo(entry.stall).a && !Object.hasOwn(stalls, entry.stall)).map(entry => entry.stall));
  const confirmed = standard.filter((id) => stalls[id].a && booked.has(id)).length;
  const available = ids.filter((id) => stallStatus(id) === 'available').length;
  const value = (number) => hasData || preview ? number : '—';
  text('metric-total', capacity + custom.length + outsideInventory.size);
  text('metric-booked', value(bookings.length));
  text('metric-available', value(available));
  text('metric-outstanding', value(pkr(outstanding)));
  text('occupancy-percent', value(Math.round(100 * confirmed / capacity) + '%'));
  text('occupancy-description', hasData || preview ? confirmed + ' of ' + capacity + ' stalls booked' : 'Waiting for booking data');
  const totals = { 'fin-total': expected, 'fin-collected': collected, 'fin-outstanding': outstanding, 'pay-collected': collected, 'pay-outstanding': outstanding };
  for (const [id, amount] of Object.entries(totals)) text(id, value(pkr(amount)));
  const percent = expected > 0 ? Math.min(100, Math.round(collected / expected * 100)) : 0;
  $('collection-meter').setAttribute('aria-valuenow', String(percent));
  [...$('collection-meter').children].forEach((segment, index, segments) => segment.classList.toggle('filled', index < Math.round(percent * segments.length / 100)));
  for (const status of Object.keys(paymentNames)) text('kpi-' + status, value(bookings.filter((entry) => entry.paymentStatus === status).length));
  const now = new Date();
  [now, new Date(now.getTime() - 86400000)].forEach((date, index) => text(index ? 'da-yesterday' : 'da-today', value(bookings.filter((entry) => {
    const timestamp = new Date(entry.bookingTs || '');
    return Number.isFinite(timestamp.getTime()) && day.format(timestamp) === day.format(date);
  }).length)));
  text('activity-date', calendar.format(now) + ' · Pakistan time');
  for (const zone of zones) {
    const active = zoneStalls(zone).filter((id) => stalls[id].a);
    const count = active.filter((id) => booked.has(id)).length;
    text('matrix-' + zone.id, value(count) + '/' + active.length);
    const extras = custom.filter(stall => stall.z === zone.id);
    const remote = [...outsideInventory].filter(id => stallInfo(id).z === zone.id);
    const zoneBookings = count + extras.filter(stall => booked.has(stall.id)).length + remote.length;
    text('zone-' + zone.id, value(zoneBookings) + ' booked');
    text('zone-range-' + zone.id, zone.range + (extras.length ? ' + ' + extras.length + ' custom' : ''));
    const progress = $('progress-' + zone.id);
    progress.max = active.length + extras.length + remote.length;
    progress.value = zoneBookings;
  }
  document.querySelectorAll('[data-matrix]').forEach((cell) => { cell.dataset.status = stallStatus(cell.dataset.matrix); });
  if (view === 'map') renderMap();
  if (view === 'bookings') renderVendors();
  if (view === 'reminders') renderReminders();
  if (view === 'admin') renderFinance();
}

function resizeMap() {
  const viewport = $('map-viewport');
  if (!viewport.clientWidth) return;
  const minimum = viewport.classList.contains('is-custom-floor') ? 0.35 : 0.78;
  const scale = Math.max(minimum, Math.min(1, (viewport.clientWidth - 20) / 660));
  const style = $('map-scale').style;
  if (style.getPropertyValue('--map-scale') !== String(scale)) style.setProperty('--map-scale', scale);
}
new ResizeObserver(() => requestAnimationFrame(resizeMap)).observe($('map-viewport'));

function updateList(id, html) {
  const element = $(id);
  if (element.dataset.markup === html) return;
  const focused = element.contains(document.activeElement) ? document.activeElement.dataset : null;
  element.innerHTML = html;
  element.dataset.markup = html;
  if (focused) [...element.querySelectorAll('button')].find((item) => item.dataset.action === focused.action &&
    item.dataset.stall === focused.stall && item.dataset.entry === focused.entry)?.focus({ preventScroll: true });
}

function renderMap() {
  floorEditor.render();
  resizeMap();
  if (floorEditor.isEditing()) return;
  const zone = $('map-zone').value;
  const search = $('stall-search').value.trim().toLowerCase();
  const matches = (id) => (!zone || zone === stallInfo(id).z) && (!search || stallName(id).toLowerCase().includes(search));
  const floor = floorEditor.currentFloor();
  const ids = floor ? floor.pieces.filter(piece => piece.type !== 'landmark').map(piece => piece.id) : zones.flatMap(zoneStalls);
  const layout = floor ? $('custom-floor-pieces') : $('default-floor-pieces');
  layout.querySelectorAll('[data-layout-stall]').forEach((element) => {
    const id = element.dataset.layoutStall;
    element.dataset.status = stallStatus(id);
    element.classList.toggle('dimmed', !matches(id));
    element.setAttribute('aria-label', 'Stall ' + stallName(id) + ', ' + statusLabel(id));
  });
  const matching = ids.filter(matches);
  text('map-index-count', matching.length + (matching.length === 1 ? ' stall' : ' stalls'));
  const html = matching.map((id) => '<button type="button" class="map-index-row" data-action="stall" ' + stallAttr(id) +
    ' data-zone="' + stallInfo(id).z + '"><span class="stall-token">' + esc(stallName(id)) + '</span><span>' +
    esc(zoneFor(id)?.name || '') + '</span><span class="status-text" data-status="' + stallStatus(id) +
    '">' + statusLabel(id) + '</span></button>').join('');
  const empty = floor && !ids.length ? 'Add stalls with the layout editor.' : 'No stalls match your search.';
  updateList('map-index-results', html || '<p class="muted">' + empty + '</p>');
}

function renderFloorPicker() {
  const picker = $('floor-map-native');
  const { active, maps } = getFloorMaps();
  const items = [defaultFloor, ...maps];
  const optionsChanged = picker.options.length !== items.length ||
    items.some((item, index) => picker.options[index]?.value !== item.id || picker.options[index]?.text !== item.name);
  if (optionsChanged) picker.replaceChildren(...items.map(item => new Option(item.name, item.id)));
  picker.value = active;
  picker.dispatchEvent(new Event('floor-options-updated'));
}

function focusFloorPicker() {
  requestAnimationFrame(() => {
    const control = $('floor-map-picker').dataset.enhanced ? $('floor-map-trigger') : $('floor-map-native');
    control.focus({ preventScroll: true });
  });
}

function showFloorNameForm(floor) {
  showDialog(floor ? 'Rename floor map' : 'Add floor map', floor?.name || 'Give the new layout a name.',
    '<form id="floor-name-form" class="stack" aria-describedby="dialog-error">' +
    '<label for="floor-map-name">Map name</label><input id="floor-map-name" class="native-input" name="name" maxlength="50" required />' +
    '<div class="inline-actions">' + button('Cancel', 'close-dialog') +
    '<button type="submit" class="ui-button ui-primary">' + (floor ? 'Save name' : 'Create map') + '</button></div></form>');
  if (floor) $('floor-name-form').dataset.floorId = floor.id;
  const name = $('floor-map-name');
  name.value = floor?.name || '';
  name.select();
  name.focus();
}

function renderVendors() {
  const query = $('vendor-search').value.trim().toLowerCase();
  const filtered = bookings.filter((entry) => [entry.vendor, entry.brand, stallName(entry.stall), stallInfo(entry.stall).floorName, entry.phone]
    .some((value) => String(value ?? '').toLowerCase().includes(query)));
  text('vendor-count', filtered.length + (filtered.length === 1 ? ' booking' : ' bookings'));
  $('vendor-table').hidden = !filtered.length;
  $('vendor-empty').hidden = filtered.length > 0;
  $('vendor-empty-action').hidden = Boolean(query);
  text('vendor-empty-title', query ? 'No matching bookings' : !hasData && !preview ? 'Bookings unavailable' : 'No bookings yet');
  text('vendor-empty-description', query ? 'Try a different vendor, brand, stall, or phone number.' : !hasData && !preview ? 'Refresh once the workspace reconnects.' : 'Book a stall to add your first vendor to the directory.');
  updateList('vendor-rows', filtered.map((entry) => {
    const phone = esc(entry.phone);
    const due = pkr(entry.due);
    const brand = [entry.brand, stallInfo(entry.stall).floorName].filter(Boolean).join(' · ');
    const viewLabel = '<span class="vendor-view-label">View booking</span><span class="vendor-view-short">View</span>';
    return '<tr><td>' + stallToken(entry.stall) + '</td><td><strong>' + esc(entry.vendor) + '</strong><small>' + esc(brand) +
      '</small><small class="vendor-mobile-detail">' + phone + '</small></td><td>' + phone + '</td><td>' + paymentState(entry) +
      '<small class="vendor-mobile-detail">' + due + ' due</small></td><td>' + due + '</td><td>' +
      button(viewLabel, 'stall', stallAttr(entry.stall) + ' aria-label="View booking"', 'ghost') + '</td></tr>';
  }).join(''));
}

function stallToken(id) {
  return '<span class="stall-token" data-zone="' + (zoneFor(id)?.id || '') + '">' + esc(stallName(id)) + '</span>';
}

function paymentState(entry) {
  const status = Object.hasOwn(paymentNames, entry.paymentStatus) ? entry.paymentStatus : 'pending';
  return '<span class="payment-state ' + status + '">' + paymentNames[status] + '</span>';
}

function stallAttr(id) { return 'data-stall="' + esc(id) + '"'; }
function entryAttr(id) { return 'data-entry="' + esc(id) + '"'; }

function renderReminders() {
  const owing = bookings.filter((entry) => Number(entry.due) > 0);
  text('reminder-count', owing.length + (owing.length === 1 ? ' vendor' : ' vendors') + ' with a balance');
  $('reminders-list').hidden = !owing.length;
  $('reminder-empty').hidden = owing.length > 0;
  text('reminder-empty-title', !hasData && !preview ? 'Payments unavailable' : 'No outstanding payments');
  text('reminder-empty-description', !hasData && !preview ? 'Refresh once the workspace reconnects.' : 'Vendors with an unpaid balance will appear here.');
  updateList('reminders-list', owing.map((entry) => '<article class="reminder-row">' + stallToken(entry.stall) + '<div><strong>' + esc(entry.vendor) +
    '</strong><small>' + esc([entry.brand, stallInfo(entry.stall).floorName, entry.phone].filter(Boolean).join(' · ')) +
    '</small></div><strong class="amount-due">' + pkr(entry.due) +
    ' due</strong><div class="inline-actions">' + button('View booking', 'stall', stallAttr(entry.stall), 'ghost') +
    button('Copy reminder', 'copy-reminder', stallAttr(entry.stall)) + '</div></article>').join(''));
}

async function copyReminder(id) {
  const entry = booked.get(id);
  if (!entry?.due) return;
  const copy = 'Dear ' + entry.vendor + ', a balance of ' + pkr(entry.due) + ' is outstanding for stall ' + stallName(id) +
    ' at ' + (stallInfo(id).floorName || 'Fest Bazaar') + '. Please complete your payment before the event. Thank you.';
  try { await navigator.clipboard.writeText(copy); notify('Reminder copied for ' + stallName(id) + '.'); }
  catch {
    showDialog('Payment reminder', 'Stall ' + stallName(id), '<label>Copy this message<textarea class="native-input" id="reminder-message" rows="5" readonly></textarea></label>');
    $('reminder-message').value = copy;
    $('reminder-message').select();
  }
}

function showDialog(title, subtitle, html = '') {
  const dialog = $('work-dialog');
  if (!dialog.open) previousFocus = document.activeElement;
  text('dialog-title', title);
  message('dialog-subtitle', subtitle);
  $('dialog-body').innerHTML = html;
  message('dialog-error');
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('[data-action="close-dialog"]').focus();
}

$('work-dialog').addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
$('work-dialog').addEventListener('close', () => {
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  else $('heading-' + view).focus({ preventScroll: true });
  $('dialog-body').replaceChildren();
});

function chooseStall() {
  const onMap = view === 'map';
  const floor = floorEditor.currentFloor();
  const custom = stallInventory().filter(entry => !onMap || entry.floorId === floor?.id);
  const options = zones.map((zone) => {
    const original = onMap && floor ? [] : zoneStalls(zone).map(id => ({ id, name: id, floorName: '' }));
    const available = [...original, ...custom.filter(entry => entry.z === zone.id)].filter(entry => stallStatus(entry.id) === 'available');
    return available.length ? '<optgroup label="' + esc(zone.name) + '">' + available.map(entry =>
      '<option value="' + esc(entry.id) + '">' + esc([entry.name, entry.floorName].filter(Boolean).join(' · ')) + '</option>').join('') + '</optgroup>' : '';
  }).join('');
  const notice = live() ? '' : '<p class="notice">' + (preview ? 'You can inspect the booking form in preview mode.' : 'Availability needs to sync before you can save.') + '</p>';
  showDialog('New booking', 'Select a stall to start a vendor booking.', options ?
    '<form id="choose-stall" class="stack"><div><label for="choose-stall-id">Stall</label><select id="choose-stall-id" name="stall" class="native-input" required><option value="" selected disabled>Choose a stall</option>' +
    options + '</select></div>' + notice + '<div class="inline-actions"><a class="ui-button ui-outline" href="#map" data-action="close-dialog">Open floor map</a>' +
    '<button class="ui-button ui-primary" type="submit">Continue</button></div></form>' : '<p class="notice">There are no available stalls.</p>');
}

function openStall(id, editing = false) {
  const entry = booked.get(id);
  const zone = zoneFor(id);
  if (!zone && !entry) return;
  if (!entry && stallStatus(id) === 'unavailable') {
    showDialog('Stall ' + stallName(id), stallLocation(id, zone.name), '<p class="notice">This stall is unavailable for bookings.</p>');
    return;
  }
  if (entry && !editing) { showBooking(entry); return; }
  showDialog((editing ? 'Edit booking · ' : 'Book stall ') + stallName(id), zone ? stallLocation(id, zone.name) : entry.zone);
  $('dialog-body').append($('booking-template').content.cloneNode(true));
  const form = $('booking-form');
  form.dataset.stall = id;
  form.dataset.editing = editing ? 'true' : '';
  if (editing) {
    for (const name of ['vendor', 'brand', 'phone', 'items', 'total', 'paid']) form.elements[name].value = entry[name] ?? '';
    $('booking-logo-field').hidden = true;
    text('save-booking', 'Save changes');
  }
  updateDue(form);
  setPermissions();
  form.elements.vendor.focus();
}

function updateDue(form) {
  form.elements.due.value = pkr(Math.max(0, Number(form.elements.total.value) - Number(form.elements.paid.value)));
}

function logoUrl(value) {
  try { const link = new URL(value); return ['https:', 'http:'].includes(link.protocol) ? link.href : ''; }
  catch { return ''; }
}

function pairs(values) {
  return '<dl class="booking-details">' + values.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value || '—') + '</dd></div>').join('') + '</dl>';
}

function showBooking(entry) {
  const id = entry.stall;
  const logo = logoUrl(entry.logoUrl);
  const attrs = stallAttr(id) + ' data-live-write';
  const logoMarkup = logo ? '<div class="vendor-logo"><img src="' + esc(logo) + '" alt="Vendor logo" /><div class="inline-actions"><a class="ui-button ui-outline" href="' +
    esc(logo) + '" target="_blank" rel="noopener noreferrer">View logo</a>' + button('Download logo', 'download-logo', stallAttr(id)) +
    button('Remove logo', 'remove-logo', attrs, 'ghost') + '</div></div>' : '';
  const zone = zoneFor(id);
  showDialog('Stall ' + stallName(id) + ' · ' + entry.brand, (zone ? stallLocation(id, zone.name) : entry.zone) + ' · Booked',
    pairs([['Vendor', entry.vendor], ['Phone', entry.phone], ['Items', entry.items], ['Booked on', entry.date]]) +
    '<div class="detail-payment">' + paymentState(entry) + pairs([['Total fee', pkr(entry.total)], ['Paid', pkr(entry.paid)], ['Due', pkr(entry.due)]]) + '</div>' +
    logoMarkup + '<label>' + (logo ? 'Replace' : 'Upload') + ' vendor logo<input class="native-input" type="file" data-upload-logo="' + esc(id) +
    '" data-live-write accept="image/*" /></label><div class="inline-actions">' +
    (entry.due > 0 ? button('Mark fully paid', 'clear-payment', attrs, 'primary') : '') + button('Edit booking', 'edit-booking', attrs) +
    button('Download invoice', 'invoice', stallAttr(id)) + '</div>' + button('Remove booking', 'remove-booking', attrs, 'destructive'));
  setPermissions();
}

function submitBooking(form) {
  const id = form.dataset.stall;
  const editing = Boolean(form.dataset.editing);
  const data = new FormData(form);
  const payload = Object.fromEntries(['vendor', 'brand', 'phone', 'items'].map((name) => [name, String(data.get(name)).trim()]));
  payload.phone = payload.phone.replace(/[^0-9]/g, '');
  payload.total = Number(data.get('total'));
  payload.paid = Number(data.get('paid'));
  if (!payload.vendor || !payload.brand) { message('dialog-error', 'Enter a vendor and brand name.'); return; }
  if (payload.phone.length !== 11) { message('dialog-error', 'Enter an 11-digit phone number.'); form.elements.phone.focus(); return; }
  if (!Number.isFinite(payload.total) || !(payload.total > 0 && payload.paid >= 0 && payload.paid <= payload.total)) { message('dialog-error', 'Enter a positive fee and a payment between zero and the total fee.'); return; }
  if (!editing && stallStatus(id) !== 'available') { message('dialog-error', 'Stall ' + stallName(id) + ' is no longer available.'); return; }
  const logo = data.get('logo');
  if (!editing && logo?.size && !validLogo(logo)) { message('dialog-error', 'Choose an image no larger than 10 MB.'); return; }
  void write($('save-booking'), async () => {
    const result = editing ? await request(url('bookings', id), 'PUT', payload) :
      await request('/api/bookings', 'POST', { ...payload, stall: id, zone: stallLocation(id, zoneFor(id).apiName) });
    setBookings(result.bookings);
    refresh();
    let outcome = editing ? 'Booking ' + stallName(id) + ' updated.' : 'Stall ' + stallName(id) + ' booked.';
    if (!editing && logo?.size) {
      try { await uploadLogo(id, logo); }
      catch { outcome += ' The logo could not be uploaded. Try again from the booking.'; }
    }
    if (booked.has(id)) showBooking(booked.get(id));
    notify(outcome);
  });
}

function validLogo(file) { return file.type.startsWith('image/') && file.size <= 10 * 1024 * 1024; }

async function uploadLogo(id, logo) {
  const form = new FormData();
  form.set('logo', logo);
  const result = await request(url('bookings', id) + '/logo', 'POST', form);
  if (Array.isArray(result.bookings)) setBookings(result.bookings);
  else if (result.logoUrl) setBookings(bookings.map((entry) => entry.stall === id ? { ...entry, logoUrl: result.logoUrl } : entry));
}

function confirmation(title, description, action, attrs, isAdmin = false) {
  showDialog(title, '', '<p>' + esc(description) + '</p><div class="inline-actions">' + button('Cancel', 'close-dialog') +
    button('Confirm', action, attrs + (isAdmin ? ' data-admin-write' : ' data-live-write'), 'destructive') + '</div>');
  setPermissions();
}

function setPermissions() {
  document.querySelectorAll('[data-live-write]').forEach((element) => { element.disabled = !live(); });
  document.querySelectorAll('[data-admin-write]').forEach((element) => { element.disabled = !admin(); });
  const submit = $('save-booking');
  if (submit) {
    submit.disabled = !live() || busy;
    message('booking-connection', live() ? '' : preview ? 'Booking changes are disabled in preview mode.' : 'Reconnect to verify availability before saving.');
  }
}

async function loadFinance() {
  if (role !== 'admin' || busy) return;
  const current = ++financeRevision;
  try {
    const [result, archive] = await Promise.all([request('/api/financials'), request('/api/archive')]);
    if (current !== financeRevision) return;
    financials = result;
    archives = archive.events || [];
    renderFinance();
  } catch (error) {
    if (current === financeRevision) message('finance-status', error.message);
  }
}

function financeMetrics(summary) {
  const percent = (value) => value == null ? '—' : Number(value).toFixed(1) + '%';
  const amount = (value) => value == null ? '—' : pkr(value);
  return [
    ['Capital invested', amount(summary?.totalCapital)],
    ['Revenue collected', amount(summary?.revenueCollected)],
    ['Outstanding', amount(summary?.revenueOutstanding)],
    ['Total expenses', amount(summary?.totalExpenses)],
    [(summary?.netProfit ?? 0) < 0 ? 'Net loss' : 'Net profit', summary ? amount(Math.abs(summary.netProfit)) : '—'],
    ['Profit margin', percent(summary?.profitMargin)],
    ['Return on investment', percent(summary?.roi)],
  ];
}

function renderFinance() {
  const notice = preview ? 'Preview mode. Connect the CRM to view and edit event finances.' : financials ? '' : 'Waiting for financial data.';
  if (notice || financials) message('finance-status', notice);
  updateList('finance-summary', financeMetrics(financials?.summary).map(([label, value]) =>
    '<div class="metric surface finance-metric"><h2>' + label + '</h2><strong class="metric-value is-currency">' + value + '</strong></div>').join(''));
  for (const [id, records] of [['capital', financials?.capital], ['expense', financials?.expenses]]) {
    const html = (records || []).map((entry) => '<article class="ledger-entry"><div><strong>' + esc(entry.description) + '</strong><small>' +
      esc([entry.date, entry.category].filter(Boolean).join(' · ')) + '</small></div><span>' + pkr(entry.amount) + '</span>' +
      button('Remove', 'remove-ledger', entryAttr(entry.id) + ' data-ledger="' + id + '" data-admin-write', 'ghost') + '</article>').join('');
    updateList(id + '-list', html || '<p class="muted">' + (id === 'capital' ? 'No capital entries' : 'No expenses') + '</p>');
  }
  const entries = Object.entries(financials?.breakdown || {}).filter(([, value]) => value > 0);
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
  updateList('expense-breakdown', entries.map(([category, amount]) => '<div class="breakdown-row"><div><span>' + esc(category) +
    '</span><strong>' + pkr(amount) + '</strong></div><progress aria-label="' + esc(category) + '" value="' + amount + '" max="' + total +
    '"></progress></div>').join('') || '<p class="muted">Recorded expenses will appear here.</p>');
  const stallIds = [...zones.flatMap(zoneStalls).filter(id => stalls[id].a), ...stallInventory().map(stall => stall.id)];
  const stallButtons = stallIds.map((id) => button(esc(stallName(id)), 'toggle-stall',
    stallAttr(id) + ' data-admin-write aria-pressed="' + disabled.has(id) + '" aria-label="' + (disabled.has(id) ? 'Enable ' : 'Disable ') +
    esc([stallName(id), stallInfo(id).floorName].filter(Boolean).join(' · ')) + '"',
    disabled.has(id) ? 'secondary' : 'outline'));
  updateList('stall-management', stallButtons.join(''));
  updateList('archive-list', archives.map((entry) => '<article class="ledger-entry"><div><strong>' + esc(entry.name) +
    '</strong><small>' + esc(entry.date) + ' · ' + esc(entry.bookingsCount) + ' bookings</small></div><span>' + pkr(entry.netProfit) +
    '</span><div class="inline-actions">' + button('View', 'view-archive', entryAttr(entry.id), 'ghost') +
    button('Remove', 'remove-archive', entryAttr(entry.id) + ' data-admin-write', 'ghost') + '</div></article>').join('') ||
    '<p class="muted">No archived events.</p>');
  setPermissions();
}

async function archiveDetails(id) {
  if (role !== 'admin') return;
  try {
    const { event } = await request(url('archive', id));
    if (role !== 'admin') return;
    const rows = (event.bookings || []).map((entry) => '<div class="ledger-entry"><div><strong>' + esc(describeStall(entry.stall, entry.zone).name) + ' · ' +
      esc(entry.vendor) + '</strong><small>' + esc(entry.brand) + '</small></div><span>' + pkr(entry.total) + '</span>' +
      paymentState(entry) + '</div>').join('');
    const items = (records) => (records || []).map((entry) => '<div class="ledger-entry"><div><strong>' + esc(entry.description) +
      '</strong><small>' + esc([entry.date, entry.category].filter(Boolean).join(' · ')) + '</small></div><span>' + pkr(entry.amount) + '</span></div>').join('');
    showDialog(event.name, 'Archived ' + event.date, pairs(financeMetrics(event.financials?.summary)) +
      '<h3>Bookings</h3>' + (rows || '<p class="muted">No bookings.</p>') + '<h3>Capital</h3>' +
      (items(event.financials?.capital) || '<p class="muted">No capital entries.</p>') + '<h3>Expenses</h3>' +
      (items(event.financials?.expenses) || '<p class="muted">No expenses.</p>'));
  } catch (error) { notify(error.message); }
}

function ledgerResource(kind) { return kind === 'capital' ? 'capital' : 'expenses'; }

function submitLedger(form, trigger) {
  const data = new FormData(form);
  const kind = form.id === 'capital-form' ? 'capital' : 'expense';
  const description = String(data.get('description')).trim();
  const amount = Number(data.get('amount'));
  if (!description || !Number.isFinite(amount) || amount <= 0) {
    message(kind + '-error', 'Enter a description and a positive amount.');
    return;
  }
  void write(trigger, async () => {
    const result = await request('/api/' + ledgerResource(kind), 'POST', { description, amount, category: data.get('category') });
    financials = result.financials;
    form.reset();
    renderFinance();
    notify(kind === 'capital' ? 'Capital contribution added.' : 'Expense added.');
  }, { isAdmin: true, errorId: kind + '-error' });
}

function startReset() {
  resetBackup = false;
  if (!financials) { notify('Load financial data before starting a reset.'); return; }
  if (!bookings.length && !financials.capital.length && !financials.expenses.length) { notify('There is no event data to reset.'); return; }
  const recent = archives.some((event) => Date.now() - Number(event.dateRaw) < 4 * 60 * 60 * 1000);
  if (!recent) {
    showDialog('Archive the event first', '', '<p>Create an event archive before resetting. The most recent archive must be within the last four hours.</p>' +
      button('Open event archive', 'open-archive'));
    return;
  }
  showDialog('Reset event data', 'This permanently clears the current event.', '<p>The reset will remove ' + bookings.length + ' bookings, ' +
    financials.capital.length + ' capital entries, and ' + financials.expenses.length + ' expenses. Event archives are kept.</p>' +
    button('Download CSV backup', 'reset-backup', 'data-admin-write') +
    '<form id="reset-form" class="stack" hidden><label>Type RESET to confirm<input name="confirmation" class="native-input" required pattern="RESET" autocomplete="off" /></label>' +
    '<button type="submit" class="ui-button ui-destructive" data-admin-write>Reset current event</button></form>');
  setPermissions();
}

function download(data, filename, type) {
  const objectUrl = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}

function backupCsv() {
  const csv = (row) => row.map((value) => {
    const raw = String(value ?? '');
    const cell = typeof value === 'string' && /^[\s]*[=+\-@]/.test(raw) ? "'" + raw : raw;
    return '"' + cell.replace(/"/g, '""') + '"';
  }).join(',');
  const lines = [
    ['Fest Bazaar backup'], ['Bookings'], ['Stall', 'Zone', 'Vendor', 'Brand', 'Phone', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Date'],
    ...bookings.map((entry) => [entry.stall, entry.zone, entry.vendor, entry.brand, entry.phone, entry.items, entry.total, entry.paid, entry.due, entry.paymentStatus, entry.date]),
    [], ['Capital'], ['Date', 'Description', 'Amount'],
    ...financials.capital.map((entry) => [entry.date, entry.description, entry.amount]),
    [], ['Expenses'], ['Date', 'Category', 'Description', 'Amount'],
    ...financials.expenses.map((entry) => [entry.date, entry.category, entry.description, entry.amount]),
    [], ['Profit and loss'], ...financeMetrics(financials.summary),
  ];
  download('\uFEFF' + lines.map(csv).join('\r\n'), 'FestBazaar_Backup_' + new Date().toISOString().slice(0, 10) + '.csv', 'text/csv;charset=utf-8');
  resetBackup = true;
  $('reset-form').hidden = false;
  $('reset-form').elements.confirmation.focus();
}

const actions = {
  'new-booking': chooseStall,
  'add-floor-map': () => showFloorNameForm(),
  'rename-floor-map': () => {
    const floor = floorEditor.currentFloor();
    if (floor) showFloorNameForm(floor);
  },
  'delete-floor-map': () => {
    const floor = floorEditor.currentFloor();
    if (!floor) return;
    showDialog('Delete floor map?', floor.name,
      '<form id="delete-floor-form" class="stack" aria-describedby="dialog-error">' +
      '<p>This removes the layout and its stall placements from this browser. Vendor bookings and payments stay in the CRM.</p>' +
      '<div class="inline-actions">' + button('Cancel', 'close-dialog') +
      '<button type="submit" class="ui-button ui-destructive">Delete map</button></div></form>');
    $('delete-floor-form').dataset.floorId = floor.id;
    $('delete-floor-form').querySelector('[data-action="close-dialog"]').focus();
  },
  'edit-floor-layout': () => floorEditor.setEditing(!floorEditor.isEditing()),
  'remove-floor-item': () => floorEditor.remove(),
  'stall': (target) => openStall(target.dataset.stall),
  'edit-booking': (target) => openStall(target.dataset.stall, true),
  'close-dialog': (_target, event) => { if (!busy) $('work-dialog').close(); else event.preventDefault(); },
  'cancel-access': cancelAccess,
  'logout': logout,
  'refresh': async () => { await sync(); if (view === 'admin') await loadFinance(); },
  'copy-reminder': (target) => copyReminder(target.dataset.stall),
  'clear-payment': (target) => write(target, async () => {
    const id = target.dataset.stall;
    const result = await request(url('bookings', id) + '/clear-payment', 'POST');
    setBookings(result.bookings);
    showBooking(booked.get(id));
    refresh();
    notify('Payment cleared for ' + stallName(id) + '.');
  }),
  'remove-booking': (target) => confirmation('Remove booking?', 'The vendor booking will be removed and stall ' +
    stallName(target.dataset.stall) + ' returned to inventory.', 'delete-booking', stallAttr(target.dataset.stall)),
  'delete-booking': (target) => write(target, async () => {
    const result = await request(url('bookings', target.dataset.stall), 'DELETE');
    setBookings(result.bookings);
    $('work-dialog').close();
    refresh();
    notify('Booking removed.');
  }),
  'invoice': async (target) => {
    const entry = booked.get(target.dataset.stall);
    if (entry) {
      const { downloadInvoice } = await import('./lib/invoice.js');
      downloadInvoice({ ...entry, stall: stallName(entry.stall) }, entry.zone || zoneFor(entry.stall)?.name);
    }
  },
  'download-logo': async (target) => {
    const logo = logoUrl(booked.get(target.dataset.stall)?.logoUrl);
    if (!logo) return;
    const response = await fetch(logo);
    if (!response.ok) throw new Error('The logo could not be downloaded.');
    const image = await response.blob();
    const extension = image.type.split('/')[1]?.split('+')[0] || 'png';
    download(image, 'Logo_' + target.dataset.stall + '.' + extension, image.type);
  },
  'remove-logo': (target) => confirmation('Remove vendor logo?', 'This will delete the uploaded image from the booking.', 'delete-logo', stallAttr(target.dataset.stall)),
  'delete-logo': (target) => write(target, async () => {
    const id = target.dataset.stall;
    const result = await request(url('bookings', id) + '/logo', 'DELETE');
    setBookings(result.bookings);
    showBooking(booked.get(id));
    notify('Logo removed.');
  }),
  'toggle-stall': (target) => write(target, async () => {
    const id = target.dataset.stall;
    const enable = disabled.has(id);
    const result = await request(url('disabled-stalls', id), enable ? 'DELETE' : 'POST');
    disabled = new Set(result.disabled);
    refresh();
    notify('Stall ' + stallName(id) + (enable ? ' enabled.' : ' disabled.'));
  }, { isAdmin: true, errorId: null }),
  'remove-ledger': (target) => confirmation('Remove this entry?', 'The entry will be removed from event finances.', 'delete-ledger',
    entryAttr(target.dataset.entry) + ' data-ledger="' + target.dataset.ledger + '"', true),
  'delete-ledger': (target) => write(target, async () => {
    const result = await request(url(ledgerResource(target.dataset.ledger), target.dataset.entry), 'DELETE');
    financials = result.financials;
    renderFinance();
    $('work-dialog').close();
    notify('Entry removed.');
  }, { isAdmin: true }),
  'view-archive': (target) => archiveDetails(target.dataset.entry),
  'remove-archive': (target) => confirmation('Delete archived event?', 'The saved snapshot will be permanently deleted.', 'delete-archive', entryAttr(target.dataset.entry), true),
  'delete-archive': (target) => write(target, async () => {
    const result = await request(url('archive', target.dataset.entry), 'DELETE');
    archives = result.events;
    renderFinance();
    $('work-dialog').close();
    notify('Archived event deleted.');
  }, { isAdmin: true }),
  'backup': async () => {
    if (!admin()) return;
    const result = await request('/api/bookings');
    download(JSON.stringify(result.bookings, null, 2), 'FestBazaar_Bookings_' + new Date().toISOString().slice(0, 10) + '.json', 'application/json');
    notify('Booking backup downloaded.');
  },
  'open-archive': () => {
    $('work-dialog').close();
    $('archive-section').open = true;
    requestAnimationFrame(() => $('archive-form').elements.name.focus());
  },
  'reset': startReset,
  'reset-backup': backupCsv,
};

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled || !Object.hasOwn(actions, target.dataset.action)) return;
  Promise.resolve(actions[target.dataset.action](target, event)).catch((error) => notify(error.message));
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.id === 'floor-name-form') {
    event.preventDefault();
    try {
      const name = form.elements.name.value.trim();
      const id = form.dataset.floorId;
      if (id) renameFloor(id, name);
      else createFloor(name);
      $('work-dialog').close();
      notify(id ? 'Renamed map to ' + name + '.' : 'Map created. Choose ' + name + ' in the floor map selector.');
      if (!id) focusFloorPicker();
    } catch (error) { message('dialog-error', error.message); }
  }
  if (form.id === 'delete-floor-form') {
    event.preventDefault();
    try {
      const map = deleteFloor(form.dataset.floorId);
      $('work-dialog').close();
      notify('Deleted map ' + map.name + '.');
      focusFloorPicker();
    } catch (error) { message('dialog-error', error.message); }
  }
  if (form.id === 'choose-stall') {
    event.preventDefault();
    openStall(form.elements.stall.value);
  }
  if (form.id === 'booking-form') {
    event.preventDefault();
    submitBooking(form);
  }
  if (['capital-form', 'expense-form'].includes(form.id)) {
    event.preventDefault();
    submitLedger(form, event.submitter);
  }
  if (form.id === 'archive-form') {
    event.preventDefault();
    const name = form.elements.name.value.trim();
    if (!name) { notify('Enter an event name.'); return; }
    void write(event.submitter, async () => {
      const result = await request('/api/archive', 'POST', { name });
      archives = result.events;
      form.reset();
      renderFinance();
      notify('Event snapshot archived.');
    }, { isAdmin: true, errorId: null });
  }
  if (form.id === 'reset-form') {
    event.preventDefault();
    if (!resetBackup || form.elements.confirmation.value !== 'RESET') return;
    void write(event.submitter, async () => {
      const result = await request('/api/reset', 'POST');
      setBookings([]);
      financials = undefined;
      $('work-dialog').close();
      refresh();
      notify(result.message);
    }, { isAdmin: true }).then(loadFinance);
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'stall-search') renderMap();
  if (event.target.id === 'vendor-search') renderVendors();
  if (event.target.form?.id === 'booking-form') updateDue(event.target.form);
});

document.addEventListener('change', (event) => {
  const input = event.target;
  if (input.id === 'map-zone') renderMap();
  if (input.id === 'floor-map-native') selectFloor(input.value);
  if (input.dataset.uploadLogo && live() && !busy) {
    const file = input.files[0];
    if (!file) return;
    if (!validLogo(file)) { message('dialog-error', 'Choose an image no larger than 10 MB.'); return; }
    void write(input, async () => {
      await uploadLogo(input.dataset.uploadLogo, file);
      showBooking(booked.get(input.dataset.uploadLogo));
      notify('Vendor logo uploaded.');
    });
  }
});

const floorEditor = initFloorMapEditor({
  refresh,
  canRemoveStall: id => (preview || live()) && !booked.has(id) && !disabled.has(id),
  statusFor: stallStatus,
  statusLabel,
});
let activeFloorId = floorEditor.currentFloor()?.id;
subscribeFloorMaps(() => {
  renderFloorPicker();
  if (!role) return;
  const next = floorEditor.currentFloor()?.id;
  if (activeFloorId !== next) {
    $('stall-search').value = '';
    $('map-zone').value = '';
    activeFloorId = next;
  }
  refresh();
});
renderFloorPicker();
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('online', () => void sync());
setInterval(() => { if (!document.hidden) void sync(); }, 10000);
if (role) {
  $('workspace').inert = false;
  navigate();
  void sync();
} else openAccess();
