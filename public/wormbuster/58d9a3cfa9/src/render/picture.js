/*
 * picture.js: which of the three pictures the camera shows: the day camera's,
 * the thermal one or night vision. One at a time, and one place that tells
 * everybody who draws a different one.
 *
 *   createPicture({ thermal, videoLook, onChange }) -> {
 *     name,                 'day' | 'thermal' | 'night'
 *     set(name),            onChange(name) hears of it, and the hunt in hand
 *     toggle(name),         that one, or back to day from it
 *     begin(scene, { light, same }),   another sortie: scene is its
 *                           createHuntScene, light its level.light, same
 *                           whether it is the one there was before
 *   }
 *   pictureFor(name, { light, same }) -> what a sortie begins with: the picture
 *                           belonged to the last one, unless this is the same
 *                           one or as dark. At night the day camera shows next
 *                           to nothing, so nobody is left alone with it
 *
 * thermal is createThermal's, videoLook createVideoLook's. The picture's shape
 * changes with it: read videoLook.picture again in onChange.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export function pictureFor(name, { light, same }) {
  if (same) return name;
  if (light === 'night') return name === 'day' ? 'night' : name;
  return name === 'thermal' && light === 'evening' ? name : 'day';
}

export function createPicture({ thermal, videoLook, onChange }) {
  let name = 'day';
  let scene = null;

  const picture = {
    get name() { return name; },
    set(next) {
      if (next === name) return;
      name = next;
      const hot = name === 'thermal';
      thermal.setOn(hot);
      videoLook.setPicture(name);
      scene?.setThermal(hot);
      onChange(name);
    },
    toggle(which) {
      picture.set(name === which ? 'day' : which);
    },
    begin(next, sortie) {
      scene = null;
      picture.set(pictureFor(name, sortie));
      scene = next;
      scene.setThermal(name === 'thermal');
    },
  };
  return picture;
}
