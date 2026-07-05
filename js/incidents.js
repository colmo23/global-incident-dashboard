import * as THREE from 'three';
import { latLonToVec3, GLOBE_RADIUS } from './globe.js';

const CHAR_DELAY_MS = 38;

const panel     = document.getElementById('incident-panel');
const elId      = document.getElementById('panel-id');
const elLoc     = document.getElementById('field-location');
const elTime    = document.getElementById('field-time');
const elSev     = document.getElementById('field-severity');
const elDetails = document.getElementById('field-details');
const elCoord   = document.getElementById('coord-display');

// Reveal text one character at a time into `el`, applying optional CSS class.
// Returns the interval ID so callers can cancel if needed.
function typeInto(el, text, cssClass, onDone) {
  el.className = 'field-value' + (cssClass ? ' ' + cssClass : '');
  el.textContent = '';

  const cursor = document.createElement('span');
  cursor.className = 'cursor';
  el.appendChild(cursor);

  let i = 0;
  const id = setInterval(() => {
    if (i < text.length) {
      el.insertBefore(document.createTextNode(text[i++]), cursor);
    } else {
      clearInterval(id);
      el.removeChild(cursor);
      if (onDone) onDone();
    }
  }, CHAR_DELAY_MS);
  return id;
}

function sevClass(sev) {
  const map = { CRITICAL: 'sev-critical', HIGH: 'sev-high', MEDIUM: 'sev-medium', LOW: 'sev-low' };
  return map[sev] ?? '';
}

// Show an incident in the telex panel, chaining each field sequentially.
export function showIncident(incident) {
  elId.textContent = `ER-${incident.id}`;
  elCoord.innerHTML = `LAT ${incident.lat.toFixed(2)}°&nbsp;&nbsp;LON ${incident.lon.toFixed(2)}°`;

  [elLoc, elTime, elSev, elDetails].forEach(el => { el.textContent = ''; el.className = 'field-value'; });

  panel.classList.add('visible');

  typeInto(elLoc, `${incident.city}, ${incident.country}`, null, () => {
    typeInto(elTime, incident.time, null, () => {
      typeInto(elSev, incident.severity, sevClass(incident.severity), () => {
        typeInto(elDetails, incident.details, null, null);
      });
    });
  });
}

// Place the marker on the globeGroup at the incident lat/lon.
// The marker is a Sprite so it always faces the camera — no orientation needed.
export function placeMarker(marker, globeGroup, lat, lon) {
  if (marker.sprite.parent !== globeGroup) globeGroup.add(marker.sprite);
  marker.sprite.position.copy(latLonToVec3(lat, lon, GLOBE_RADIUS + 0.1));
  marker.sprite.visible = true;
}

// Animate globeGroup Y-rotation and camera zoom toward the incident location.
export function zoomToIncident(globeGroup, camera, lat, lon, duration, onDone) {
  // Target globe rotation: face `lon` toward +Z (camera direction)
  // Shortest angular delta to avoid >180° spin
  const targetRotY = -lon * Math.PI / 180;
  const startRotY  = globeGroup.rotation.y;
  let delta = ((targetRotY - startRotY) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;

  // Place camera along the outward normal through the city so it's centred in view.
  // Origin, city, and camera are collinear after the globe rotation, so lookAt(0,0,0)
  // automatically frames the city regardless of latitude.
  const startCam = camera.position.clone();
  const latRad   = lat * Math.PI / 180;
  const zDist    = 3.6;
  const endCam   = new THREE.Vector3(
    0,
    zDist * Math.sin(latRad),
    zDist * Math.cos(latRad),
  );

  _animate(duration, (t) => {
    globeGroup.rotation.y = startRotY + delta * t;
    camera.position.lerpVectors(startCam, endCam, t);
    camera.lookAt(0, 0, 0);
  }, onDone);
}

// Animate camera back to default position.
export function zoomOut(camera, duration, onDone) {
  const startCam = camera.position.clone();
  const endCam   = new THREE.Vector3(0, 0, 6);

  _animate(duration, (t) => {
    camera.position.lerpVectors(startCam, endCam, t);
    camera.lookAt(0, 0, 0);
  }, onDone);
}

// Smooth ease-in-out animation helper, calls tick(t) each frame where t ∈ [0,1].
function _animate(duration, tick, onDone) {
  const start = performance.now();

  function step() {
    const raw  = Math.min((performance.now() - start) / duration, 1);
    const ease = raw < 0.5 ? 2 * raw * raw : -1 + (4 - 2 * raw) * raw;
    tick(ease);
    if (raw < 1) requestAnimationFrame(step);
    else if (onDone) onDone();
  }

  requestAnimationFrame(step);
}
