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

const VERSION = '1d23f52cbd';
const FILES = ["./1d23f52cbd/src/main.js","./1d23f52cbd/src/sim/sim.js","./1d23f52cbd/src/sim/flight.js","./1d23f52cbd/src/sim/link.js","./1d23f52cbd/src/sim/attitude.js","./1d23f52cbd/src/config/rates.js","./1d23f52cbd/src/config/flight.js","./1d23f52cbd/src/input/input.js","./1d23f52cbd/src/input/keyboard.js","./1d23f52cbd/src/input/touch.js","./1d23f52cbd/src/input/switches.js","./1d23f52cbd/src/world/terrain.js","./1d23f52cbd/src/targets/hunt.js","./1d23f52cbd/src/targets/people.js","./1d23f52cbd/src/mission/mission.js","./1d23f52cbd/src/mission/ladder.js","./1d23f52cbd/src/mission/deck.js","./1d23f52cbd/src/targets/props.js","./1d23f52cbd/src/mission/guide.js","./1d23f52cbd/src/render/scene.js","./1d23f52cbd/src/render/camera.js","./1d23f52cbd/src/render/spottercam.js","./1d23f52cbd/src/render/terrainmesh.js","./1d23f52cbd/src/render/economy.js","./1d23f52cbd/src/render/huntscene.js","./1d23f52cbd/src/render/props.js","./1d23f52cbd/src/audio/clatter.js","./1d23f52cbd/src/render/models.js","./1d23f52cbd/src/render/project.js","./1d23f52cbd/src/render/thermal.js","./1d23f52cbd/src/render/videolook.js","./1d23f52cbd/src/render/picture.js","./1d23f52cbd/src/render/lens.js","./1d23f52cbd/src/audio/audio.js","./1d23f52cbd/src/ui/osd.js","./1d23f52cbd/src/ui/notices.js","./1d23f52cbd/src/ui/voice.js","./1d23f52cbd/src/ui/flags.js","./1d23f52cbd/src/ui/pause.js","./1d23f52cbd/src/ui/settings.js","./1d23f52cbd/src/ui/guide.js","./1d23f52cbd/src/ui/coach.js","./1d23f52cbd/src/ui/osdformat.js","./1d23f52cbd/src/ui/phone.js","./1d23f52cbd/src/ui/touchsticks.js","./1d23f52cbd/src/ui/calibrate.js","./1d23f52cbd/src/ui/start.js","./1d23f52cbd/src/ui/switches.js","./1d23f52cbd/src/ui/nextbird.js","./1d23f52cbd/src/ui/result.js","./1d23f52cbd/src/ui/still.js","./1d23f52cbd/src/i18n/index.js","./1d23f52cbd/src/sim/world.js","./1d23f52cbd/src/sim/upload.js","./1d23f52cbd/src/sim/ground.js","./1d23f52cbd/src/targets/body.js","./1d23f52cbd/src/targets/layout.js","./1d23f52cbd/src/input/gamepad.js","./1d23f52cbd/src/input/mapping.js","./1d23f52cbd/src/input/bindings.js","./1d23f52cbd/src/input/padreader.js","./1d23f52cbd/src/input/switchlearn.js","./1d23f52cbd/src/util/rng.js","./1d23f52cbd/src/world/layout.js","./1d23f52cbd/src/world/heights.js","./1d23f52cbd/src/world/roads.js","./1d23f52cbd/src/world/fields.js","./1d23f52cbd/src/world/villages.js","./1d23f52cbd/src/world/treelines.js","./1d23f52cbd/src/world/trenches.js","./1d23f52cbd/src/world/craters.js","./1d23f52cbd/src/world/carve.js","./1d23f52cbd/src/world/segmentgrid.js","./1d23f52cbd/src/world/launch.js","./1d23f52cbd/src/world/maps.js","./1d23f52cbd/src/world/geometry.js","./1d23f52cbd/src/targets/nav.js","./1d23f52cbd/src/targets/route.js","./1d23f52cbd/src/targets/targets.js","./1d23f52cbd/src/targets/scenes.js","./1d23f52cbd/src/mission/blast.js","./1d23f52cbd/src/mission/dossier.js","./1d23f52cbd/src/targets/drive.js","./1d23f52cbd/src/world/deck.js","./1d23f52cbd/src/targets/mind.js","./1d23f52cbd/src/targets/tuning.js","./1d23f52cbd/src/targets/limbs.js","./1d23f52cbd/src/targets/act.js","./1d23f52cbd/src/mission/plan.js","./1d23f52cbd/src/targets/goal.js","./1d23f52cbd/src/mission/hitlocation.js","./1d23f52cbd/src/mission/facts.js","./1d23f52cbd/src/mission/specials.js","./1d23f52cbd/src/targets/props/outing.js","./1d23f52cbd/src/targets/props/removal.js","./1d23f52cbd/src/targets/props/shed.js","./1d23f52cbd/src/targets/props/balloons.js","./1d23f52cbd/src/targets/props/roof.js","./1d23f52cbd/src/targets/props/parade.js","./1d23f52cbd/src/targets/sight.js","./1d23f52cbd/src/render/sky.js","./1d23f52cbd/src/render/frame.js","./1d23f52cbd/src/render/groundmesh.js","./1d23f52cbd/src/render/groundmaterial.js","./1d23f52cbd/src/render/groundtexture.js","./1d23f52cbd/src/render/roadmesh.js","./1d23f52cbd/src/render/treemesh.js","./1d23f52cbd/src/render/weedmesh.js","./1d23f52cbd/src/render/housemesh.js","./1d23f52cbd/src/render/townmesh.js","./1d23f52cbd/src/render/peoplemesh.js","./1d23f52cbd/src/render/vehicles.js","./1d23f52cbd/src/render/effects.js","./1d23f52cbd/src/render/tracks.js","./1d23f52cbd/src/render/littermesh.js","./1d23f52cbd/src/render/washermesh.js","./1d23f52cbd/src/render/dronemesh.js","./1d23f52cbd/src/render/replay.js","./1d23f52cbd/src/render/replaycam.js","./1d23f52cbd/src/render/limbs.js","./1d23f52cbd/src/render/deathframe.js","./1d23f52cbd/src/render/meshkit.js","./1d23f52cbd/src/render/props/outing.js","./1d23f52cbd/src/render/props/removal.js","./1d23f52cbd/src/render/props/shed.js","./1d23f52cbd/src/render/props/balloons.js","./1d23f52cbd/src/render/props/roof.js","./1d23f52cbd/src/render/props/parade.js","./1d23f52cbd/src/render/videoshader.js","./1d23f52cbd/src/audio/sound.js","./1d23f52cbd/src/ui/horizon.js","./1d23f52cbd/src/ui/osdfont.js","./1d23f52cbd/src/ui/osdink.js","./1d23f52cbd/src/ui/dom.js","./1d23f52cbd/src/ui/choices.js","./1d23f52cbd/src/ui/words.js","./1d23f52cbd/src/ui/thumbs.js","./1d23f52cbd/src/ui/guideplace.js","./1d23f52cbd/src/ui/touchicons.js","./1d23f52cbd/src/ui/touchplace.js","./1d23f52cbd/src/input/calibration.js","./1d23f52cbd/src/ui/briefing.js","./1d23f52cbd/src/ui/coupons.js","./1d23f52cbd/src/ui/mugshot.js","./1d23f52cbd/src/ui/pictures.js","./1d23f52cbd/src/mission/remarks.js","./1d23f52cbd/src/i18n/uk.js","./1d23f52cbd/src/i18n/ru.js","./1d23f52cbd/src/world/noise.js","./1d23f52cbd/src/world/maps/roof.js","./1d23f52cbd/src/world/maps/parade.js","./1d23f52cbd/src/world/maps/town.js","./1d23f52cbd/src/world/town.js","./1d23f52cbd/src/targets/scenes/outing.js","./1d23f52cbd/src/targets/scenes/removal.js","./1d23f52cbd/src/targets/scenes/shed.js","./1d23f52cbd/src/targets/scenes/balloons.js","./1d23f52cbd/src/targets/scenes/roof.js","./1d23f52cbd/src/targets/scenes/parade.js","./1d23f52cbd/src/mission/damage.js","./1d23f52cbd/src/mission/specials/outing.js","./1d23f52cbd/src/mission/specials/removal.js","./1d23f52cbd/src/mission/specials/shed.js","./1d23f52cbd/src/mission/specials/balloons.js","./1d23f52cbd/src/mission/specials/roof.js","./1d23f52cbd/src/mission/specials/parade.js","./1d23f52cbd/src/render/palette.js","./1d23f52cbd/src/render/townground.js","./1d23f52cbd/src/render/treeshape.js","./1d23f52cbd/src/render/mason.js","./1d23f52cbd/src/render/townthings.js","./1d23f52cbd/src/render/soldiermodel.js","./1d23f52cbd/src/render/soldierparts.js","./1d23f52cbd/src/render/crowdmesh.js","./1d23f52cbd/src/render/particles.js","./1d23f52cbd/src/render/soldierpose.js","./1d23f52cbd/src/render/vehiclemodels.js","./1d23f52cbd/src/render/marks.js","./1d23f52cbd/src/ui/briefingmap.js","./1d23f52cbd/src/ui/picturelist.js","./1d23f52cbd/src/render/oldtank.js","./1d23f52cbd/styles.css","./1d23f52cbd/osd.css","./1d23f52cbd/touch.css","./1d23f52cbd/assets/icons/apple-touch-icon.png","./1d23f52cbd/assets/icons/icon-192.png","./1d23f52cbd/assets/icons/icon-512.png","./1d23f52cbd/assets/icons/maskable-512.png","./1d23f52cbd/assets/models/ak12.glb","./1d23f52cbd/assets/models/btr82a.glb","./1d23f52cbd/assets/models/hat.glb","./1d23f52cbd/assets/models/helmet.glb","./1d23f52cbd/assets/models/litter.glb","./1d23f52cbd/assets/models/moto.glb","./1d23f52cbd/assets/models/rucksack.glb","./1d23f52cbd/assets/models/t72b3.glb","./1d23f52cbd/assets/models/uaz452.glb","./1d23f52cbd/assets/models/vest.glb","./1d23f52cbd/assets/models/washer.glb","./1d23f52cbd/assets/orders/balloon.jpg","./1d23f52cbd/assets/orders/boot.jpg","./1d23f52cbd/assets/orders/glasses.jpg","./1d23f52cbd/assets/orders/hands.jpg","./1d23f52cbd/assets/orders/heat.jpg","./1d23f52cbd/assets/orders/loot.jpg","./1d23f52cbd/assets/orders/man.jpg","./1d23f52cbd/assets/orders/moto.jpg","./1d23f52cbd/assets/orders/parade.jpg","./1d23f52cbd/assets/orders/roof.jpg","./1d23f52cbd/assets/orders/shed.jpg","./1d23f52cbd/assets/orders/tank.jpg","./1d23f52cbd/assets/orders/truck.jpg","./1d23f52cbd/assets/orders/two.jpg","./1d23f52cbd/assets/orders/van.jpg","./1d23f52cbd/assets/paid/coat.jpg","./1d23f52cbd/assets/paid/desk.jpg","./1d23f52cbd/assets/paid/fish.jpg","./1d23f52cbd/assets/paid/onions.jpg","./1d23f52cbd/assets/paid/sign.jpg","./1d23f52cbd/assets/paid/towels.jpg","./1d23f52cbd/assets/pockets/boots.jpg","./1d23f52cbd/assets/pockets/chess.jpg","./1d23f52cbd/assets/pockets/drawing.jpg","./1d23f52cbd/assets/pockets/drum.jpg","./1d23f52cbd/assets/pockets/duck.jpg","./1d23f52cbd/assets/pockets/gift.jpg","./1d23f52cbd/assets/pockets/gnome.jpg","./1d23f52cbd/assets/pockets/hairdryer.jpg","./1d23f52cbd/assets/pockets/icecream.jpg","./1d23f52cbd/assets/pockets/icon.jpg","./1d23f52cbd/assets/pockets/keys.jpg","./1d23f52cbd/assets/pockets/lure.jpg","./1d23f52cbd/assets/pockets/medal.jpg","./1d23f52cbd/assets/pockets/phone.jpg","./1d23f52cbd/assets/pockets/propeller.jpg","./1d23f52cbd/assets/pockets/remote.jpg","./1d23f52cbd/assets/pockets/scratch.jpg","./1d23f52cbd/assets/pockets/sock.jpg","./1d23f52cbd/assets/pockets/socket.jpg","./1d23f52cbd/assets/pockets/spoon.jpg","./1d23f52cbd/assets/pockets/tag.jpg","./1d23f52cbd/assets/pockets/tap.jpg","./1d23f52cbd/assets/pockets/tin.jpg","./1d23f52cbd/assets/pockets/toothbrush.jpg","./1d23f52cbd/assets/portraits/mid-1.jpg","./1d23f52cbd/assets/portraits/mid-2.jpg","./1d23f52cbd/assets/portraits/mid-3.jpg","./1d23f52cbd/assets/portraits/mid-4.jpg","./1d23f52cbd/assets/portraits/mid-5.jpg","./1d23f52cbd/assets/portraits/mid-6.jpg","./1d23f52cbd/assets/portraits/old-1.jpg","./1d23f52cbd/assets/portraits/old-2.jpg","./1d23f52cbd/assets/portraits/old-3.jpg","./1d23f52cbd/assets/portraits/old-4.jpg","./1d23f52cbd/assets/portraits/old-5.jpg","./1d23f52cbd/assets/portraits/young-1.jpg","./1d23f52cbd/assets/portraits/young-2.jpg","./1d23f52cbd/assets/portraits/young-3.jpg","./1d23f52cbd/assets/portraits/young-4.jpg","./1d23f52cbd/assets/portraits/young-5.jpg","./1d23f52cbd/assets/portraits/zone-1.jpg","./1d23f52cbd/assets/portraits/zone-2.jpg","./1d23f52cbd/vendor/three/three.module.min.js","./1d23f52cbd/vendor/three/LICENSE","./1d23f52cbd/vendor/webfpv/sim.wasm","./1d23f52cbd/vendor/webfpv/betaflight-default.diff","./1d23f52cbd/vendor/webfpv/LICENSE","./1d23f52cbd/app.webmanifest"];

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
