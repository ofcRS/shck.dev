/*
 * roads.js: the layout's straight road runs as map-space centre lines the
 * physics will accept: evenly spaced points under a metre apart, bent only
 * by the layout's smooth warp, so no point turns by more than a fraction of
 * a degree. z is filled in by terrain.js once the ground exists.
 *
 *   buildRoads(layout) -> [{ points: [{x, y, z}], width, closed, kind, length }]
 *
 * kind: 'through' crosses the whole map, 'road' is the third long road,
 * 'track' a field track, 'street' a village side street. Array order is the
 * layout's spec order, so roads 0 and 1 are always the two through-roads.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { resample, polylineLength } from './geometry.js';

/* The physics cuts any segment longer than 1 m (measured with its climb) in
 * two, which would double the point count; stay clearly under. */
export const ROAD_POINT_SPACING = 0.95;

export function buildRoads(layout) {
  return layout.specs.map((spec) => {
    const run = Math.abs(spec.b.u - spec.a.u) + Math.abs(spec.b.v - spec.a.v);
    const pieces = Math.ceil(run / 0.5);
    const fine = [];
    for (let i = 0; i <= pieces; i += 1) {
      const t = i / pieces;
      fine.push(layout.warp(spec.a.u + (spec.b.u - spec.a.u) * t, spec.a.v + (spec.b.v - spec.a.v) * t, { x: 0, y: 0 }));
    }
    const points = resample(fine, ROAD_POINT_SPACING);
    return { points, width: spec.width, closed: false, kind: spec.kind, length: polylineLength(points) };
  });
}
