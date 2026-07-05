import * as THREE from 'three';
import { buildScene, createMarker } from './globe.js';
import { showIncident, placeMarker, zoomToIncident, zoomOut } from './incidents.js';
import { INCIDENTS, CYCLE_INTERVAL_MS, ZOOM_DURATION_MS } from './config.js';
import { runIntro } from './intro.js';

const canvas = document.getElementById('globe-canvas');
const { scene, camera, renderer, globeGroup } = buildScene(canvas);
const marker = createMarker();

let incidentIndex = 0;
let rotating      = true;

function runCycle() {
  rotating = false;

  const incident = INCIDENTS[incidentIndex];
  placeMarker(marker, globeGroup, incident.lat, incident.lon);

  zoomToIncident(globeGroup, camera, incident.lat, incident.lon, ZOOM_DURATION_MS, () => {
    showIncident(incident);

    setTimeout(() => {
      panel.classList.remove('visible');
      marker.sprite.visible = false;

      zoomOut(camera, 1100, () => {
        rotating      = true;
        incidentIndex = (incidentIndex + 1) % INCIDENTS.length;
        setTimeout(runCycle, 1800);
      });
    }, CYCLE_INTERVAL_MS);
  });
}

// panel reference for hide
const panel = document.getElementById('incident-panel');

// Run intro, then start the incident cycle once it's dismissed
runIntro().then(() => setTimeout(runCycle, 600));

// Render loop
const clock = new THREE.Clock();

(function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  if (rotating) globeGroup.rotation.y += 0.12 * dt;

  marker.tick();
  renderer.render(scene, camera);
}());
