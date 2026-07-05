import * as THREE from 'three';

export const GLOBE_RADIUS = 2;

export function buildScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x050810, 1);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.1,
    5000,
  );
  camera.position.set(0, 0, 6);

  // Stars
  const starPos = new Float32Array(3000 * 3);
  for (let i = 0; i < starPos.length; i++) starPos[i] = (Math.random() - 0.5) * 3000;
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.7, transparent: true, opacity: 0.45 }),
  ));

  const globeGroup = new THREE.Group();
  scene.add(globeGroup);

  // Core sphere — starts with a plain dark material; texture applied async below
  const sphereMat = new THREE.MeshLambertMaterial({
    color: 0x071828,
    emissive: 0x020c18,
  });
  const sphereMesh = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64), sphereMat);
  globeGroup.add(sphereMesh);

  // Lat/lon grid overlay
  _buildGrid(globeGroup);

  // Atmosphere glow
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS * 1.12, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0x0033cc, transparent: true, opacity: 0.055, side: THREE.BackSide }),
  ));
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS * 1.04, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0x0099ff, transparent: true, opacity: 0.025, side: THREE.FrontSide }),
  ));

  // Lighting
  scene.add(new THREE.AmbientLight(0x112244, 3));
  const sun = new THREE.DirectionalLight(0x7799ff, 4);
  sun.position.set(8, 4, 6);
  scene.add(sun);

  // Load country outlines async — applies to sphere once ready
  _buildEarthTexture().then(texture => {
    sphereMat.map = texture;
    sphereMat.color.set(0xffffff); // let texture drive the colour
    sphereMat.needsUpdate = true;
  }).catch(err => console.warn('Earth texture failed, using plain sphere:', err));

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { scene, camera, renderer, globeGroup };
}

// Fetch world-atlas TopoJSON from jsDelivr (CORS-enabled CDN) and render
// country outlines onto a canvas to use as a sphere texture.
async function _buildEarthTexture() {
  const W = 2048, H = 1024;
  const offscreen = document.createElement('canvas');
  offscreen.width = W; offscreen.height = H;
  const ctx = offscreen.getContext('2d');

  // Ocean base
  ctx.fillStyle = '#030d1a';
  ctx.fillRect(0, 0, W, H);

  const topo = await fetch(
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
  ).then(r => r.json());

  const polygons = _decodeTopo(topo, 'countries');

  // Land fill
  ctx.fillStyle = 'rgba(0, 35, 70, 0.85)';
  ctx.strokeStyle = '#00ffcc';
  ctx.lineWidth = 0.9;

  for (const rings of polygons) {
    ctx.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const x = (ring[i][0] + 180) / 360 * W;
        const y = (90 - ring[i][1]) / 180 * H;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(offscreen);
  // Three.js SphereGeometry places U=0.25 at +Z (camera-facing axis), but
  // the canvas draws lon=0° at U=0.5. Shift by +0.25 to align them.
  texture.wrapS = THREE.RepeatWrapping;
  texture.offset.x = 0.25;
  return texture;
}

// Minimal TopoJSON → array-of-rings decoder (no external library needed).
// Returns an array of polygons; each polygon is an array of rings;
// each ring is an array of [lon, lat] pairs.
function _decodeTopo(topology, objectName) {
  const { scale, translate } = topology.transform;

  // Delta-decode arcs into geographic coordinates
  const arcs = topology.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => {
      x += dx; y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });

  const getArc = i => (i >= 0 ? arcs[i] : [...arcs[~i]].reverse());

  const results = [];
  for (const geom of topology.objects[objectName].geometries) {
    if (geom.type === 'Polygon') {
      results.push(geom.arcs.map(ring => ring.flatMap(getArc)));
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.arcs) {
        results.push(poly.map(ring => ring.flatMap(getArc)));
      }
    }
  }
  return results;
}

function _buildGrid(group) {
  const R = GLOBE_RADIUS * 1.003;
  const mat = new THREE.LineBasicMaterial({ color: 0x00ffcc, transparent: true, opacity: 0.11 });

  for (let lat = -80; lat <= 80; lat += 20) {
    const phi = (90 - lat) * Math.PI / 180;
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const theta = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(R * Math.sin(phi) * Math.sin(theta), R * Math.cos(phi), R * Math.sin(phi) * Math.cos(theta)));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }

  for (let lon = 0; lon < 360; lon += 20) {
    const theta = lon * Math.PI / 180;
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const phi = (i / 128) * Math.PI;
      pts.push(new THREE.Vector3(R * Math.sin(phi) * Math.sin(theta), R * Math.cos(phi), R * Math.sin(phi) * Math.cos(theta)));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  }
}

// Geographic coordinates → 3D point on sphere surface.
// Camera sits at (0,0,z); lon=0 lat=0 → (0,0,+r), directly facing camera.
export function latLonToVec3(lat, lon, r = GLOBE_RADIUS) {
  const phi   = (90 - lat) * Math.PI / 180;
  const theta = lon * Math.PI / 180;
  return new THREE.Vector3(
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.cos(theta),
  );
}

export function createMarker() {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: _buildCrosshairTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.scale.set(0.45, 0.45, 1);
  sprite.visible = false;

  let phase = 0;

  function tick() {
    if (!sprite.visible) return;
    phase += 0.04;
    const s = 0.45 + Math.sin(phase) * 0.04;
    sprite.scale.set(s, s, 1);
  }

  return { sprite, tick };
}

function _buildCrosshairTexture() {
  const S = 128, cx = 64, cy = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');

  ctx.strokeStyle = '#ff4400';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#ff6600';
  ctx.shadowBlur = 6;

  // Outer circle with 4 gaps at cardinal points
  const R = 42, gapHalf = 0.28; // radians
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, R, i * Math.PI / 2 + gapHalf, (i + 1) * Math.PI / 2 - gapHalf);
    ctx.stroke();
  }

  // Crosshair ticks (gap around center)
  const inner = 9, outer_t = 24;
  ctx.beginPath();
  ctx.moveTo(cx - outer_t, cy); ctx.lineTo(cx - inner, cy);
  ctx.moveTo(cx + inner,   cy); ctx.lineTo(cx + outer_t, cy);
  ctx.moveTo(cx, cy - outer_t); ctx.lineTo(cx, cy - inner);
  ctx.moveTo(cx, cy + inner);   ctx.lineTo(cx, cy + outer_t);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = '#ff4400';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();

  return new THREE.CanvasTexture(canvas);
}
