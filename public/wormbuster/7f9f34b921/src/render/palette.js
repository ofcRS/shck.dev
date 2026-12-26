/*
 * palette.js: the colours of the land. December: thin wind-blown snow over
 * dead grass, straw and black earth, bare wood, snow on the roofs. Kept in
 * one place so the ground, the weeds, the trees and the houses stay in one
 * key. The ground colours are what shows where the snow does not lie.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/* Ground, as CSS colours for the canvas the ground texture is painted on. */
export const GROUND = {
  fallow: '#574d3a',
  ploughed: '#30271f',
  stubble: '#6c5d47',
  unharvested: '#4b3e2b',
  verge: '#453c2c',
  yard: '#574d3c',
  yardWorn: '#463c31',
  road: '#5d5449',
  roadVerge: '#5b5038',
  roadCrown: '#6e6248',
  roadRut: '#362d25',
  spoil: '#4b3f30',
  trench: '#1c1713',
  scorch: '#171412',
  ejecta: '#352b22',
};

/* Snow in the open, and snow that wheels and boots have been over. */
export const SNOW = 0xeef1f5;
export const SNOW_DIRTY = 0xc6c4bf;

/* Dead stalks, picked along by each plant's own draw. */
export const WEEDS = [0x8a7658, 0x6f5c42, 0x584733, 0x43372a, 0x9a8767];

/* Bark. TREE_TONES multiply it, picked along by each tree's tone. */
export const BARK = 0x4a423a;
export const TREE_TONES = [0x9a948c, 0xb4a898, 0xcfc4b4, 0xe6d6bd, 0xd2d3c6, 0xfff0d8];

export const HOUSE_WALLS = [0xbcb7aa, 0xa9a595, 0x8fa39c, 0x8d6654, 0xa89d80];
export const HOUSE_ROOFS = [0x5c5e62, 0x74493a, 0x72756f, 0x4f4a45];
export const HOUSE_BURNT = 0x7c6a5c;
export const CHARRED = 0x211c19;
export const SHED_WALLS = [0x6e6354, 0x7b7466, 0x5f594f];
