/*
 * sw.js: the published game without a network. scripts/build-site.js fills in the
 * two lines below and puts this beside the page; the page registers it there, and
 * the folder it lies in is all it ever looks at. `bun run dev` has none.
 *
 * ONE CACHE FOR ONE VERSION, with its page and every file that page can ask for,
 * all of them or none: so a page out of a cache never asks for a file that is
 * gone. It is filled while the last version goes on working. A cache that cannot be read
 * is as good as none, and the network is asked.
 *
 * THE PAGE comes from the network, and from the cache when that has not answered
 * within PATIENCE or has nothing good to say. THE FILES, whose folder is named after
 * what is in them, come from the cache of whichever version they belong to, else
 * from the network. About anything else nothing is said, and the browser does as
 * it would.
 *
 * THE LAST VERSION goes when no window needs it. The browser waits with
 * 'activate' until all of them are closed; and where there is only one and that
 * shows this version already (it says so, see the page), there is nothing to
 * wait for.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const VERSION = 'f5e74aab00';
const FILES = ["./f5e74aab00/src/main.js","./f5e74aab00/src/sim/sim.js","./f5e74aab00/src/sim/flight.js","./f5e74aab00/src/sim/link.js","./f5e74aab00/src/sim/attitude.js","./f5e74aab00/src/config/rates.js","./f5e74aab00/src/config/flight.js","./f5e74aab00/src/input/input.js","./f5e74aab00/src/input/keyboard.js","./f5e74aab00/src/input/touch.js","./f5e74aab00/src/input/switches.js","./f5e74aab00/src/world/terrain.js","./f5e74aab00/src/targets/hunt.js","./f5e74aab00/src/targets/people.js","./f5e74aab00/src/mission/mission.js","./f5e74aab00/src/mission/ladder.js","./f5e74aab00/src/mission/deck.js","./f5e74aab00/src/targets/props.js","./f5e74aab00/src/mission/guide.js","./f5e74aab00/src/render/scene.js","./f5e74aab00/src/render/camera.js","./f5e74aab00/src/render/spottercam.js","./f5e74aab00/src/render/terrainmesh.js","./f5e74aab00/src/render/economy.js","./f5e74aab00/src/render/huntscene.js","./f5e74aab00/src/render/props.js","./f5e74aab00/src/audio/clatter.js","./f5e74aab00/src/render/models.js","./f5e74aab00/src/render/project.js","./f5e74aab00/src/render/thermal.js","./f5e74aab00/src/render/videolook.js","./f5e74aab00/src/render/picture.js","./f5e74aab00/src/render/lens.js","./f5e74aab00/src/audio/audio.js","./f5e74aab00/src/ui/osd.js","./f5e74aab00/src/ui/notices.js","./f5e74aab00/src/ui/voice.js","./f5e74aab00/src/ui/flags.js","./f5e74aab00/src/ui/pause.js","./f5e74aab00/src/ui/settings.js","./f5e74aab00/src/ui/guide.js","./f5e74aab00/src/ui/coach.js","./f5e74aab00/src/ui/osdformat.js","./f5e74aab00/src/ui/phone.js","./f5e74aab00/src/ui/touchsticks.js","./f5e74aab00/src/ui/calibrate.js","./f5e74aab00/src/ui/start.js","./f5e74aab00/src/ui/switches.js","./f5e74aab00/src/ui/nextbird.js","./f5e74aab00/src/ui/result.js","./f5e74aab00/src/ui/still.js","./f5e74aab00/src/i18n/index.js","./f5e74aab00/src/sim/world.js","./f5e74aab00/src/sim/upload.js","./f5e74aab00/src/sim/ground.js","./f5e74aab00/src/targets/body.js","./f5e74aab00/src/targets/layout.js","./f5e74aab00/src/input/gamepad.js","./f5e74aab00/src/input/mapping.js","./f5e74aab00/src/input/bindings.js","./f5e74aab00/src/input/padreader.js","./f5e74aab00/src/input/switchlearn.js","./f5e74aab00/src/util/rng.js","./f5e74aab00/src/world/layout.js","./f5e74aab00/src/world/heights.js","./f5e74aab00/src/world/roads.js","./f5e74aab00/src/world/fields.js","./f5e74aab00/src/world/villages.js","./f5e74aab00/src/world/treelines.js","./f5e74aab00/src/world/trenches.js","./f5e74aab00/src/world/craters.js","./f5e74aab00/src/world/carve.js","./f5e74aab00/src/world/segmentgrid.js","./f5e74aab00/src/world/launch.js","./f5e74aab00/src/world/maps.js","./f5e74aab00/src/world/geometry.js","./f5e74aab00/src/targets/nav.js","./f5e74aab00/src/targets/route.js","./f5e74aab00/src/targets/targets.js","./f5e74aab00/src/targets/scenes.js","./f5e74aab00/src/mission/blast.js","./f5e74aab00/src/mission/dossier.js","./f5e74aab00/src/targets/drive.js","./f5e74aab00/src/world/deck.js","./f5e74aab00/src/targets/mind.js","./f5e74aab00/src/targets/tuning.js","./f5e74aab00/src/targets/limbs.js","./f5e74aab00/src/targets/act.js","./f5e74aab00/src/mission/plan.js","./f5e74aab00/src/targets/goal.js","./f5e74aab00/src/mission/hitlocation.js","./f5e74aab00/src/mission/facts.js","./f5e74aab00/src/mission/specials.js","./f5e74aab00/src/targets/props/outing.js","./f5e74aab00/src/targets/props/removal.js","./f5e74aab00/src/targets/props/shed.js","./f5e74aab00/src/targets/props/balloons.js","./f5e74aab00/src/targets/props/roof.js","./f5e74aab00/src/targets/props/parade.js","./f5e74aab00/src/targets/sight.js","./f5e74aab00/src/render/sky.js","./f5e74aab00/src/render/frame.js","./f5e74aab00/src/render/groundmesh.js","./f5e74aab00/src/render/groundmaterial.js","./f5e74aab00/src/render/groundtexture.js","./f5e74aab00/src/render/roadmesh.js","./f5e74aab00/src/render/treemesh.js","./f5e74aab00/src/render/weedmesh.js","./f5e74aab00/src/render/housemesh.js","./f5e74aab00/src/render/townmesh.js","./f5e74aab00/src/render/peoplemesh.js","./f5e74aab00/src/render/vehicles.js","./f5e74aab00/src/render/effects.js","./f5e74aab00/src/render/tracks.js","./f5e74aab00/src/render/littermesh.js","./f5e74aab00/src/render/washermesh.js","./f5e74aab00/src/render/dronemesh.js","./f5e74aab00/src/render/replay.js","./f5e74aab00/src/render/replaycam.js","./f5e74aab00/src/render/limbs.js","./f5e74aab00/src/render/deathframe.js","./f5e74aab00/src/render/meshkit.js","./f5e74aab00/src/render/props/outing.js","./f5e74aab00/src/render/props/removal.js","./f5e74aab00/src/render/props/shed.js","./f5e74aab00/src/render/props/balloons.js","./f5e74aab00/src/render/props/roof.js","./f5e74aab00/src/render/props/parade.js","./f5e74aab00/src/render/videoshader.js","./f5e74aab00/src/audio/sound.js","./f5e74aab00/src/ui/horizon.js","./f5e74aab00/src/ui/osdfont.js","./f5e74aab00/src/ui/osdink.js","./f5e74aab00/src/ui/dom.js","./f5e74aab00/src/ui/choices.js","./f5e74aab00/src/ui/words.js","./f5e74aab00/src/ui/thumbs.js","./f5e74aab00/src/ui/guideplace.js","./f5e74aab00/src/ui/touchicons.js","./f5e74aab00/src/ui/touchplace.js","./f5e74aab00/src/input/calibration.js","./f5e74aab00/src/ui/briefing.js","./f5e74aab00/src/ui/coupons.js","./f5e74aab00/src/ui/mugshot.js","./f5e74aab00/src/ui/pictures.js","./f5e74aab00/src/mission/remarks.js","./f5e74aab00/src/i18n/uk.js","./f5e74aab00/src/i18n/ru.js","./f5e74aab00/src/world/noise.js","./f5e74aab00/src/world/maps/roof.js","./f5e74aab00/src/world/maps/parade.js","./f5e74aab00/src/world/maps/town.js","./f5e74aab00/src/world/town.js","./f5e74aab00/src/targets/scenes/outing.js","./f5e74aab00/src/targets/scenes/removal.js","./f5e74aab00/src/targets/scenes/shed.js","./f5e74aab00/src/targets/scenes/balloons.js","./f5e74aab00/src/targets/scenes/roof.js","./f5e74aab00/src/targets/scenes/parade.js","./f5e74aab00/src/mission/damage.js","./f5e74aab00/src/mission/specials/outing.js","./f5e74aab00/src/mission/specials/removal.js","./f5e74aab00/src/mission/specials/shed.js","./f5e74aab00/src/mission/specials/balloons.js","./f5e74aab00/src/mission/specials/roof.js","./f5e74aab00/src/mission/specials/parade.js","./f5e74aab00/src/render/palette.js","./f5e74aab00/src/render/townground.js","./f5e74aab00/src/render/treeshape.js","./f5e74aab00/src/render/mason.js","./f5e74aab00/src/render/townthings.js","./f5e74aab00/src/render/soldiermodel.js","./f5e74aab00/src/render/soldierparts.js","./f5e74aab00/src/render/crowdmesh.js","./f5e74aab00/src/render/particles.js","./f5e74aab00/src/render/soldierpose.js","./f5e74aab00/src/render/vehiclemodels.js","./f5e74aab00/src/render/marks.js","./f5e74aab00/src/ui/briefingmap.js","./f5e74aab00/src/ui/picturelist.js","./f5e74aab00/src/render/oldtank.js","./f5e74aab00/styles.css","./f5e74aab00/osd.css","./f5e74aab00/touch.css","./f5e74aab00/assets/icons/apple-touch-icon.png","./f5e74aab00/assets/icons/icon-192.png","./f5e74aab00/assets/icons/icon-512.png","./f5e74aab00/assets/icons/maskable-512.png","./f5e74aab00/assets/models/ak12.glb","./f5e74aab00/assets/models/btr82a.glb","./f5e74aab00/assets/models/hat.glb","./f5e74aab00/assets/models/helmet.glb","./f5e74aab00/assets/models/litter.glb","./f5e74aab00/assets/models/moto.glb","./f5e74aab00/assets/models/rucksack.glb","./f5e74aab00/assets/models/t72b3.glb","./f5e74aab00/assets/models/uaz452.glb","./f5e74aab00/assets/models/vest.glb","./f5e74aab00/assets/models/washer.glb","./f5e74aab00/assets/orders/balloon.jpg","./f5e74aab00/assets/orders/boot.jpg","./f5e74aab00/assets/orders/glasses.jpg","./f5e74aab00/assets/orders/hands.jpg","./f5e74aab00/assets/orders/heat.jpg","./f5e74aab00/assets/orders/loot.jpg","./f5e74aab00/assets/orders/man.jpg","./f5e74aab00/assets/orders/moto.jpg","./f5e74aab00/assets/orders/parade.jpg","./f5e74aab00/assets/orders/roof.jpg","./f5e74aab00/assets/orders/shed.jpg","./f5e74aab00/assets/orders/tank.jpg","./f5e74aab00/assets/orders/truck.jpg","./f5e74aab00/assets/orders/two.jpg","./f5e74aab00/assets/orders/van.jpg","./f5e74aab00/assets/paid/coat.jpg","./f5e74aab00/assets/paid/desk.jpg","./f5e74aab00/assets/paid/fish.jpg","./f5e74aab00/assets/paid/onions.jpg","./f5e74aab00/assets/paid/sign.jpg","./f5e74aab00/assets/paid/towels.jpg","./f5e74aab00/assets/pockets/boots.jpg","./f5e74aab00/assets/pockets/chess.jpg","./f5e74aab00/assets/pockets/drawing.jpg","./f5e74aab00/assets/pockets/drum.jpg","./f5e74aab00/assets/pockets/duck.jpg","./f5e74aab00/assets/pockets/gift.jpg","./f5e74aab00/assets/pockets/gnome.jpg","./f5e74aab00/assets/pockets/hairdryer.jpg","./f5e74aab00/assets/pockets/icecream.jpg","./f5e74aab00/assets/pockets/icon.jpg","./f5e74aab00/assets/pockets/keys.jpg","./f5e74aab00/assets/pockets/lure.jpg","./f5e74aab00/assets/pockets/medal.jpg","./f5e74aab00/assets/pockets/phone.jpg","./f5e74aab00/assets/pockets/propeller.jpg","./f5e74aab00/assets/pockets/remote.jpg","./f5e74aab00/assets/pockets/scratch.jpg","./f5e74aab00/assets/pockets/sock.jpg","./f5e74aab00/assets/pockets/socket.jpg","./f5e74aab00/assets/pockets/spoon.jpg","./f5e74aab00/assets/pockets/tag.jpg","./f5e74aab00/assets/pockets/tap.jpg","./f5e74aab00/assets/pockets/tin.jpg","./f5e74aab00/assets/pockets/toothbrush.jpg","./f5e74aab00/assets/portraits/mid-1.jpg","./f5e74aab00/assets/portraits/mid-2.jpg","./f5e74aab00/assets/portraits/mid-3.jpg","./f5e74aab00/assets/portraits/mid-4.jpg","./f5e74aab00/assets/portraits/mid-5.jpg","./f5e74aab00/assets/portraits/mid-6.jpg","./f5e74aab00/assets/portraits/old-1.jpg","./f5e74aab00/assets/portraits/old-2.jpg","./f5e74aab00/assets/portraits/old-3.jpg","./f5e74aab00/assets/portraits/old-4.jpg","./f5e74aab00/assets/portraits/old-5.jpg","./f5e74aab00/assets/portraits/young-1.jpg","./f5e74aab00/assets/portraits/young-2.jpg","./f5e74aab00/assets/portraits/young-3.jpg","./f5e74aab00/assets/portraits/young-4.jpg","./f5e74aab00/assets/portraits/young-5.jpg","./f5e74aab00/assets/portraits/zone-1.jpg","./f5e74aab00/assets/portraits/zone-2.jpg","./f5e74aab00/vendor/three/three.module.min.js","./f5e74aab00/vendor/three/LICENSE","./f5e74aab00/vendor/webfpv/sim.wasm","./f5e74aab00/vendor/webfpv/betaflight-default.diff","./f5e74aab00/vendor/webfpv/LICENSE","./f5e74aab00/app.webmanifest"];

/* Milliseconds: long for somebody who wants to fly, short for a bad line. */
const PATIENCE = 3000;

const { scope } = self.registration;
/* The caches of a site are one heap: ours have the folder in their names. */
const OURS = `wormbusters ${scope} `;
const cacheName = OURS + VERSION;

async function fill() {
  const page = await fetch(scope, { cache: 'no-cache' });
  /* In the middle of being published: another time, then. */
  if (!page.ok || !(await page.clone().text()).includes(`"./${VERSION}/src/main.js"`)) throw new Error(`not the page of ${VERSION}`);
  /* This version may be the one in use, published once more. */
  const had = await caches.has(cacheName);
  try {
    const cache = await caches.open(cacheName);
    await cache.addAll(FILES.map((file) => new URL(file, scope).href));
    await cache.put(scope, page);
  } catch (err) {
    if (!had) await caches.delete(cacheName);
    throw err;
  }
}

async function dropOthers() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(OURS) && name !== cacheName).map((name) => caches.delete(name)));
}

async function pageFor(request) {
  const kept = caches.open(cacheName).then((cache) => cache.match(scope)).catch(() => null);
  const asked = fetch(request, { cache: 'no-cache' });
  /* A redirect is the browser's to follow. */
  const good = asked.then((res) => (res.ok || res.type === 'opaqueredirect' ? res : null), () => null);
  const late = new Promise((done) => { setTimeout(done, PATIENCE, null); });
  return await Promise.race([good, late]) ?? await kept ?? asked;
}

async function keptFile(request) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(OURS)) continue;
    const found = await (await caches.open(name)).match(request);
    if (found) return found;
  }
  return null;
}
const fileFor = async (request) => await keptFile(request).catch(() => null) ?? fetch(request);

self.addEventListener('install', (ev) => ev.waitUntil(fill()));
self.addEventListener('activate', (ev) => ev.waitUntil(dropOthers()));
self.addEventListener('message', (ev) => {
  if (ev.data !== VERSION) return;
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((windows) => { if (windows.filter(({ url }) => url.startsWith(scope)).length === 1) return self.skipWaiting(); }));
});
self.addEventListener('fetch', (ev) => {
  const { request } = ev;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length).split(/[?#]/)[0];
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') ev.respondWith(pageFor(request));
  } else if (/^[0-9a-f]{10}\//.test(path)) ev.respondWith(fileFor(request));
});
