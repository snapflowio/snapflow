/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GUEST, HOST, SHELL } from './security-config';

const SLAB_SEGMENTS = 4;
const PLINTH_SEGMENTS = 3;

export function hostSize() {
	const width = HOST.columns * HOST.cell + (HOST.columns + 1) * HOST.gap;
	const depth = HOST.rows * HOST.cell + (HOST.rows + 1) * HOST.gap;
	return { width, depth };
}

export function cellCenters() {
	const { width, depth } = hostSize();
	const centers: Vector3[] = [];
	for (let row = 0; row < HOST.rows; row++) {
		for (let column = 0; column < HOST.columns; column++) {
			centers.push(
				new Vector3(
					-width / 2 +
						HOST.gap +
						HOST.cell / 2 +
						column * (HOST.cell + HOST.gap),
					HOST.cell / 2 + SHELL.lift,
					-depth / 2 + HOST.gap + HOST.cell / 2 + row * (HOST.cell + HOST.gap)
				)
			);
		}
	}
	return centers;
}

export function createSlabGeometry() {
	const { width, depth } = hostSize();
	return new RoundedBoxGeometry(
		width,
		HOST.slabHeight,
		depth,
		SLAB_SEGMENTS,
		HOST.slabRadius
	);
}

export function createPlinthGeometry() {
	const { width, depth } = hostSize();
	return new RoundedBoxGeometry(
		width - HOST.plinthInset,
		HOST.plinthHeight,
		depth - HOST.plinthInset,
		PLINTH_SEGMENTS,
		HOST.plinthRadius
	);
}

export function createShellGeometry() {
	return new RoundedBoxGeometry(
		HOST.cell,
		HOST.cell,
		HOST.cell,
		SHELL.segments,
		SHELL.radius
	);
}

export function createGuestGeometry() {
	return new RoundedBoxGeometry(
		GUEST.size,
		GUEST.size,
		GUEST.size,
		GUEST.segments,
		GUEST.radius
	);
}
