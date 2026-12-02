// The DOM heads-up display: lap counter, position, speed, clock, messages,
// start lights, and the menu / results screens. The canvas shows the race;
// the DOM shows the numbers, big and readable in a screenshot.

import { CARS, speedKmh } from './car.js';
import { TRACK } from './track.js';

function el(id) { return document.getElementById(id); }

export function formatTime(ms) {
  if (ms == null || ms <= 0) return '0:00.000';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Build the car-picker cards on the menu. Calls onPick(spec) when clicked.
export function buildCarPicker(onPick, selectedId) {
  const host = el('car-picks');
  host.innerHTML = '';
  for (const spec of CARS) {
    const b = document.createElement('button');
    b.className = 'carpick' + (spec.id === selectedId ? ' sel' : '');
    b.innerHTML = `<div class="swatch" style="background:${spec.color}"></div>
      <div class="nm">${spec.name}</div><div class="st">${spec.blurb}</div>`;
    b.addEventListener('click', () => onPick(spec));
    host.appendChild(b);
  }
}

export function refreshCarPicker(selectedId) {
  for (const b of el('car-picks').children) {
    const name = b.querySelector('.nm').textContent;
    const spec = CARS.find((c) => c.name === name);
    b.classList.toggle('sel', !!spec && spec.id === selectedId);
  }
}

export function showScreen(name) {
  for (const id of ['menu', 'results', 'paused']) {
    el(id).classList.toggle('hidden', id !== name);
  }
  if (!name) {
    for (const id of ['menu', 'results', 'paused']) el(id).classList.add('hidden');
  }
}

export function updateHUD(player, cars, raceMs) {
  const sorted = [...cars].sort((a, b) => b.progress - a.progress);
  const pos = sorted.indexOf(player) + 1;
  el('lap-label').textContent = player.finished
    ? 'FINISHED'
    : `LAP ${Math.min(player.lap, TRACK.laps)}/${TRACK.laps}`;
  el('pos-label').textContent = `${ordinal(pos)} / ${cars.length}`;
  el('race-label').textContent = player.finished
    ? 'Ember Ridge · race over'
    : `Ember Ridge · ${TRACK.laps} laps`;
  el('clock-label').textContent = formatTime(raceMs);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  el('best-label').textContent = best ? `Best lap ${formatTime(best)}` : 'Best lap —';
  const kmh = speedKmh(Math.abs(player.speed));
  el('speed-num').textContent = String(kmh);
  el('speedfill').style.width = `${Math.min(100, (kmh / 265) * 100).toFixed(1)}%`;
  el('gear-label').textContent = player.offTrack
    ? 'OFF TRACK — grass slows you'
    : player.skid > 0.35 ? 'DRIFTING!' : 'Throttle: W / ↑';
}

export function showMessage(big, small = '', ms = 0) {
  el('msg-big').textContent = big;
  el('msg-small').textContent = small;
  el('hud-msg').classList.remove('hidden');
  if (ms > 0) {
    window.setTimeout(() => el('hud-msg').classList.add('hidden'), ms);
  }
}

export function hideMessage() { el('hud-msg').classList.add('hidden'); }

// Start lights: 5 lamps, `lit` of them red, or all green on GO.
export function setLights(lit, go) {
  const box = el('lights');
  box.classList.remove('hidden');
  const lamps = box.querySelectorAll('.lamp');
  lamps.forEach((lamp, i) => {
    lamp.classList.toggle('on', !go && i < lit);
    lamp.classList.toggle('go', !!go);
  });
}

export function hideLights() { el('lights').classList.add('hidden'); }

// Results table after the race: position, name, total or best lap, gap.
export function showResults(cars, player) {
  const rows = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  const winner = rows[0];
  el('results-title').textContent = winner === player ? 'YOU WIN!' : `${winner.spec.name.toUpperCase()} WINS`;
  el('results-sub').textContent = winner === player
    ? 'Ember Ridge Grand Prix — champion of the ridge'
    : 'Ember Ridge Grand Prix — better luck next time';
  const table = el('results-table');
  table.innerHTML = '';
  rows.forEach((car, i) => {
    const tr = document.createElement('tr');
    const time = car.finished
      ? formatTime(car.finishTime - (car.raceStart || 0))
      : `Lap ${Math.min(car.lap, TRACK.laps)}/${TRACK.laps}`;
    const best = car.lapTimes.length ? formatTime(Math.min(...car.lapTimes)) : '—';
    tr.innerHTML = `<td>${ordinal(i + 1)}</td>
      <td><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${car.spec.color};margin-right:6px"></span>${car.spec.name}${car === player ? ' (you)' : ''}</td>
      <td class="r">${time}</td><td class="r">best ${best}</td>`;
    table.appendChild(tr);
  });
  showScreen('results');
}
