---
title: 'Wormbusters — a drone game that starts with a washing machine'
description: 'A free browser game about flying FPV strike drones in Ukraine. There are sixteen missions, and when you hit a soldier, you get his file. You can use a keyboard, a radio or a phone.'
date: 2026-12-27
tags: ['gamedev', 'fpv', 'threejs', 'webassembly']
---

Your first target is a washing machine. A Russian soldier took it from somebody's flat, got tired of
carrying it, and left it in a field. Your second target is a soldier.

Wormbusters is a free browser game about FPV strike drones in Ukraine: you see through the drone's
camera, and the drone doesn't come back. It's violent, and I'm against the war. Play it at
[shck.dev/wormbuster](/wormbuster/).

## You get his file

Most of the time you're after one or two Russian soldiers in a lot of snow. You find them by their
footprints or their body heat. They hear you coming, hide, and shoot back.

If you hit one, the picture freezes on the last thing the drone saw. Then you get his file: his
face, what was in his pockets, why he signed the contract. The soldiers are fictional, and their
portraits come from an image model.

Sometimes a man puts his hands up. You can take him prisoner. You can also kill him, and then his file
has no joke at the end, only the figures.

![Nikolai A., 50. Mortar crew, then the mortar was needed elsewhere.](/img/wormbusters/report.jpg)

## I couldn't hit anyone

I played the first version five or six times and never found a single target. You started on the
ground, far from anything, with a realistic delay before you could take off. Very authentic. No fun
at all.

Now you start in the air, and ten missions teach you one thing at a time. If you want the long way
from the ground, it's still there as a setting.

The reports had a different problem. They were long, and I kept reading the same joke. I cut most of
the text, and the game now remembers which lines you've already seen.

## A tank in a garden shed

I also made six extra missions you can play in any order. In one, eighteen soldiers ride on an open
truck, and one of them is forty today, so there is cake. In another, a truck is piled with things the
soldiers stole from a village.

![Six missions: the truck with the cake, the loot, the shed, the inflatable tanks, a flag on a roof, a very small parade.](/img/wormbusters/missions.jpg)

And there's a tank that drives around inside a garden shed. Hit the roof and you only lose some
roof. You have to fly in through the open back.

![The shed is gone. The gnome is fine.](/img/wormbusters/gnome.jpg)

## How it flies

The flight controller is Betaflight 4.5.1, the firmware many real FPV drones run, compiled to
WebAssembly by [WebFPVSimulator](https://github.com/Mathew-Harvey/WebFPVSimulator). You can fly with
a keyboard, a radio controller over USB, or two thumbs on a phone. On an iPhone, add the page to
the home screen and it runs full screen, offline too.

If you use a radio and its switches do nothing, look at the radio first. I was sure my button binding
was broken. My RadioMaster Pocket was only sending the sticks, because a new EdgeTX model has no
mixes for the switches until you add them.

## Rough edges

- The delivery van mission is too hard.
- The phone controls are a day old.
- It speaks English, Ukrainian, and Russian, and nobody has proofread the last two.

It's GPL-3.0, with the source linked from the pause menu. It's a fan project, inspired by the footage
of Magyar's Birds, a Ukrainian drone unit, and not affiliated with them.
