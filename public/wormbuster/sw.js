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

const VERSION = '58d9a3cfa9';
const FILES = ["./58d9a3cfa9/src/main.js","./58d9a3cfa9/src/sim/sim.js","./58d9a3cfa9/src/sim/flight.js","./58d9a3cfa9/src/sim/link.js","./58d9a3cfa9/src/sim/attitude.js","./58d9a3cfa9/src/config/rates.js","./58d9a3cfa9/src/config/flight.js","./58d9a3cfa9/src/input/input.js","./58d9a3cfa9/src/input/keyboard.js","./58d9a3cfa9/src/input/touch.js","./58d9a3cfa9/src/input/switches.js","./58d9a3cfa9/src/world/terrain.js","./58d9a3cfa9/src/targets/hunt.js","./58d9a3cfa9/src/targets/people.js","./58d9a3cfa9/src/mission/mission.js","./58d9a3cfa9/src/mission/ladder.js","./58d9a3cfa9/src/mission/deck.js","./58d9a3cfa9/src/targets/props.js","./58d9a3cfa9/src/mission/guide.js","./58d9a3cfa9/src/render/scene.js","./58d9a3cfa9/src/render/camera.js","./58d9a3cfa9/src/render/spottercam.js","./58d9a3cfa9/src/render/terrainmesh.js","./58d9a3cfa9/src/render/economy.js","./58d9a3cfa9/src/render/huntscene.js","./58d9a3cfa9/src/render/props.js","./58d9a3cfa9/src/audio/clatter.js","./58d9a3cfa9/src/render/models.js","./58d9a3cfa9/src/render/project.js","./58d9a3cfa9/src/render/thermal.js","./58d9a3cfa9/src/render/videolook.js","./58d9a3cfa9/src/render/picture.js","./58d9a3cfa9/src/render/lens.js","./58d9a3cfa9/src/audio/audio.js","./58d9a3cfa9/src/ui/osd.js","./58d9a3cfa9/src/ui/notices.js","./58d9a3cfa9/src/ui/voice.js","./58d9a3cfa9/src/ui/flags.js","./58d9a3cfa9/src/ui/pause.js","./58d9a3cfa9/src/ui/settings.js","./58d9a3cfa9/src/ui/guide.js","./58d9a3cfa9/src/ui/coach.js","./58d9a3cfa9/src/ui/osdformat.js","./58d9a3cfa9/src/ui/phone.js","./58d9a3cfa9/src/ui/touchsticks.js","./58d9a3cfa9/src/ui/calibrate.js","./58d9a3cfa9/src/ui/start.js","./58d9a3cfa9/src/ui/switches.js","./58d9a3cfa9/src/ui/nextbird.js","./58d9a3cfa9/src/ui/result.js","./58d9a3cfa9/src/ui/still.js","./58d9a3cfa9/src/i18n/index.js","./58d9a3cfa9/src/sim/world.js","./58d9a3cfa9/src/sim/upload.js","./58d9a3cfa9/src/sim/ground.js","./58d9a3cfa9/src/targets/body.js","./58d9a3cfa9/src/targets/layout.js","./58d9a3cfa9/src/input/gamepad.js","./58d9a3cfa9/src/input/mapping.js","./58d9a3cfa9/src/input/bindings.js","./58d9a3cfa9/src/input/padreader.js","./58d9a3cfa9/src/input/switchlearn.js","./58d9a3cfa9/src/util/rng.js","./58d9a3cfa9/src/world/layout.js","./58d9a3cfa9/src/world/heights.js","./58d9a3cfa9/src/world/roads.js","./58d9a3cfa9/src/world/fields.js","./58d9a3cfa9/src/world/villages.js","./58d9a3cfa9/src/world/treelines.js","./58d9a3cfa9/src/world/trenches.js","./58d9a3cfa9/src/world/craters.js","./58d9a3cfa9/src/world/carve.js","./58d9a3cfa9/src/world/segmentgrid.js","./58d9a3cfa9/src/world/launch.js","./58d9a3cfa9/src/world/maps.js","./58d9a3cfa9/src/world/geometry.js","./58d9a3cfa9/src/targets/nav.js","./58d9a3cfa9/src/targets/route.js","./58d9a3cfa9/src/targets/targets.js","./58d9a3cfa9/src/targets/scenes.js","./58d9a3cfa9/src/mission/blast.js","./58d9a3cfa9/src/mission/dossier.js","./58d9a3cfa9/src/targets/drive.js","./58d9a3cfa9/src/world/deck.js","./58d9a3cfa9/src/targets/mind.js","./58d9a3cfa9/src/targets/tuning.js","./58d9a3cfa9/src/targets/limbs.js","./58d9a3cfa9/src/targets/act.js","./58d9a3cfa9/src/mission/plan.js","./58d9a3cfa9/src/targets/goal.js","./58d9a3cfa9/src/mission/hitlocation.js","./58d9a3cfa9/src/mission/facts.js","./58d9a3cfa9/src/mission/specials.js","./58d9a3cfa9/src/targets/props/outing.js","./58d9a3cfa9/src/targets/props/removal.js","./58d9a3cfa9/src/targets/props/shed.js","./58d9a3cfa9/src/targets/props/balloons.js","./58d9a3cfa9/src/targets/props/roof.js","./58d9a3cfa9/src/targets/props/parade.js","./58d9a3cfa9/src/targets/sight.js","./58d9a3cfa9/src/render/sky.js","./58d9a3cfa9/src/render/frame.js","./58d9a3cfa9/src/render/groundmesh.js","./58d9a3cfa9/src/render/groundmaterial.js","./58d9a3cfa9/src/render/groundtexture.js","./58d9a3cfa9/src/render/roadmesh.js","./58d9a3cfa9/src/render/treemesh.js","./58d9a3cfa9/src/render/weedmesh.js","./58d9a3cfa9/src/render/housemesh.js","./58d9a3cfa9/src/render/townmesh.js","./58d9a3cfa9/src/render/peoplemesh.js","./58d9a3cfa9/src/render/vehicles.js","./58d9a3cfa9/src/render/effects.js","./58d9a3cfa9/src/render/tracks.js","./58d9a3cfa9/src/render/littermesh.js","./58d9a3cfa9/src/render/washermesh.js","./58d9a3cfa9/src/render/dronemesh.js","./58d9a3cfa9/src/render/replay.js","./58d9a3cfa9/src/render/replaycam.js","./58d9a3cfa9/src/render/limbs.js","./58d9a3cfa9/src/render/deathframe.js","./58d9a3cfa9/src/render/meshkit.js","./58d9a3cfa9/src/render/props/outing.js","./58d9a3cfa9/src/render/props/removal.js","./58d9a3cfa9/src/render/props/shed.js","./58d9a3cfa9/src/render/props/balloons.js","./58d9a3cfa9/src/render/props/roof.js","./58d9a3cfa9/src/render/props/parade.js","./58d9a3cfa9/src/render/videoshader.js","./58d9a3cfa9/src/audio/sound.js","./58d9a3cfa9/src/ui/horizon.js","./58d9a3cfa9/src/ui/osdfont.js","./58d9a3cfa9/src/ui/osdink.js","./58d9a3cfa9/src/ui/dom.js","./58d9a3cfa9/src/ui/choices.js","./58d9a3cfa9/src/ui/words.js","./58d9a3cfa9/src/ui/thumbs.js","./58d9a3cfa9/src/ui/guideplace.js","./58d9a3cfa9/src/ui/touchicons.js","./58d9a3cfa9/src/ui/touchplace.js","./58d9a3cfa9/src/input/calibration.js","./58d9a3cfa9/src/ui/briefing.js","./58d9a3cfa9/src/ui/coupons.js","./58d9a3cfa9/src/ui/mugshot.js","./58d9a3cfa9/src/ui/pictures.js","./58d9a3cfa9/src/mission/remarks.js","./58d9a3cfa9/src/i18n/uk.js","./58d9a3cfa9/src/i18n/ru.js","./58d9a3cfa9/src/world/noise.js","./58d9a3cfa9/src/world/maps/roof.js","./58d9a3cfa9/src/world/maps/parade.js","./58d9a3cfa9/src/world/maps/town.js","./58d9a3cfa9/src/world/town.js","./58d9a3cfa9/src/targets/scenes/outing.js","./58d9a3cfa9/src/targets/scenes/removal.js","./58d9a3cfa9/src/targets/scenes/shed.js","./58d9a3cfa9/src/targets/scenes/balloons.js","./58d9a3cfa9/src/targets/scenes/roof.js","./58d9a3cfa9/src/targets/scenes/parade.js","./58d9a3cfa9/src/mission/damage.js","./58d9a3cfa9/src/mission/specials/outing.js","./58d9a3cfa9/src/mission/specials/removal.js","./58d9a3cfa9/src/mission/specials/shed.js","./58d9a3cfa9/src/mission/specials/balloons.js","./58d9a3cfa9/src/mission/specials/roof.js","./58d9a3cfa9/src/mission/specials/parade.js","./58d9a3cfa9/src/render/palette.js","./58d9a3cfa9/src/render/townground.js","./58d9a3cfa9/src/render/treeshape.js","./58d9a3cfa9/src/render/mason.js","./58d9a3cfa9/src/render/townthings.js","./58d9a3cfa9/src/render/soldiermodel.js","./58d9a3cfa9/src/render/soldierparts.js","./58d9a3cfa9/src/render/crowdmesh.js","./58d9a3cfa9/src/render/particles.js","./58d9a3cfa9/src/render/soldierpose.js","./58d9a3cfa9/src/render/vehiclemodels.js","./58d9a3cfa9/src/render/marks.js","./58d9a3cfa9/src/ui/briefingmap.js","./58d9a3cfa9/src/ui/picturelist.js","./58d9a3cfa9/src/render/oldtank.js","./58d9a3cfa9/styles.css","./58d9a3cfa9/osd.css","./58d9a3cfa9/touch.css","./58d9a3cfa9/assets/icons/apple-touch-icon.png","./58d9a3cfa9/assets/icons/icon-192.png","./58d9a3cfa9/assets/icons/icon-512.png","./58d9a3cfa9/assets/icons/maskable-512.png","./58d9a3cfa9/assets/models/ak12.glb","./58d9a3cfa9/assets/models/btr82a.glb","./58d9a3cfa9/assets/models/hat.glb","./58d9a3cfa9/assets/models/helmet.glb","./58d9a3cfa9/assets/models/litter.glb","./58d9a3cfa9/assets/models/moto.glb","./58d9a3cfa9/assets/models/rucksack.glb","./58d9a3cfa9/assets/models/t72b3.glb","./58d9a3cfa9/assets/models/uaz452.glb","./58d9a3cfa9/assets/models/vest.glb","./58d9a3cfa9/assets/models/washer.glb","./58d9a3cfa9/assets/orders/balloon.jpg","./58d9a3cfa9/assets/orders/boot.jpg","./58d9a3cfa9/assets/orders/glasses.jpg","./58d9a3cfa9/assets/orders/hands.jpg","./58d9a3cfa9/assets/orders/heat.jpg","./58d9a3cfa9/assets/orders/loot.jpg","./58d9a3cfa9/assets/orders/man.jpg","./58d9a3cfa9/assets/orders/moto.jpg","./58d9a3cfa9/assets/orders/parade.jpg","./58d9a3cfa9/assets/orders/roof.jpg","./58d9a3cfa9/assets/orders/shed.jpg","./58d9a3cfa9/assets/orders/tank.jpg","./58d9a3cfa9/assets/orders/truck.jpg","./58d9a3cfa9/assets/orders/two.jpg","./58d9a3cfa9/assets/orders/van.jpg","./58d9a3cfa9/assets/paid/coat.jpg","./58d9a3cfa9/assets/paid/desk.jpg","./58d9a3cfa9/assets/paid/fish.jpg","./58d9a3cfa9/assets/paid/onions.jpg","./58d9a3cfa9/assets/paid/sign.jpg","./58d9a3cfa9/assets/paid/towels.jpg","./58d9a3cfa9/assets/pockets/boots.jpg","./58d9a3cfa9/assets/pockets/chess.jpg","./58d9a3cfa9/assets/pockets/drawing.jpg","./58d9a3cfa9/assets/pockets/drum.jpg","./58d9a3cfa9/assets/pockets/duck.jpg","./58d9a3cfa9/assets/pockets/gift.jpg","./58d9a3cfa9/assets/pockets/gnome.jpg","./58d9a3cfa9/assets/pockets/hairdryer.jpg","./58d9a3cfa9/assets/pockets/icecream.jpg","./58d9a3cfa9/assets/pockets/icon.jpg","./58d9a3cfa9/assets/pockets/keys.jpg","./58d9a3cfa9/assets/pockets/lure.jpg","./58d9a3cfa9/assets/pockets/medal.jpg","./58d9a3cfa9/assets/pockets/phone.jpg","./58d9a3cfa9/assets/pockets/propeller.jpg","./58d9a3cfa9/assets/pockets/remote.jpg","./58d9a3cfa9/assets/pockets/scratch.jpg","./58d9a3cfa9/assets/pockets/sock.jpg","./58d9a3cfa9/assets/pockets/socket.jpg","./58d9a3cfa9/assets/pockets/spoon.jpg","./58d9a3cfa9/assets/pockets/tag.jpg","./58d9a3cfa9/assets/pockets/tap.jpg","./58d9a3cfa9/assets/pockets/tin.jpg","./58d9a3cfa9/assets/pockets/toothbrush.jpg","./58d9a3cfa9/assets/portraits/mid-1.jpg","./58d9a3cfa9/assets/portraits/mid-2.jpg","./58d9a3cfa9/assets/portraits/mid-3.jpg","./58d9a3cfa9/assets/portraits/mid-4.jpg","./58d9a3cfa9/assets/portraits/mid-5.jpg","./58d9a3cfa9/assets/portraits/mid-6.jpg","./58d9a3cfa9/assets/portraits/old-1.jpg","./58d9a3cfa9/assets/portraits/old-2.jpg","./58d9a3cfa9/assets/portraits/old-3.jpg","./58d9a3cfa9/assets/portraits/old-4.jpg","./58d9a3cfa9/assets/portraits/old-5.jpg","./58d9a3cfa9/assets/portraits/young-1.jpg","./58d9a3cfa9/assets/portraits/young-2.jpg","./58d9a3cfa9/assets/portraits/young-3.jpg","./58d9a3cfa9/assets/portraits/young-4.jpg","./58d9a3cfa9/assets/portraits/young-5.jpg","./58d9a3cfa9/assets/portraits/zone-1.jpg","./58d9a3cfa9/assets/portraits/zone-2.jpg","./58d9a3cfa9/vendor/three/three.module.min.js","./58d9a3cfa9/vendor/three/LICENSE","./58d9a3cfa9/vendor/webfpv/sim.wasm","./58d9a3cfa9/vendor/webfpv/betaflight-default.diff","./58d9a3cfa9/vendor/webfpv/LICENSE","./58d9a3cfa9/app.webmanifest"];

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
