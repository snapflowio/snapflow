/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WORLD_LAND_MASK } from '@/data/world-land-mask';
import { CURVE, FIT, type GeoPoint, PROJECTION } from './capacity-config';

const RADIANS_PER_DEGREE = Math.PI / 180;
const QUARTER_TURN = Math.PI / 4;
const FULL_TURN_DEGREES = 360;
const HALF_TURN_DEGREES = 180;
const BITS_PER_BYTE = 8;
const CENTER = 0.5;
const EDGE_SPAN = 2;
const EARTH_RADIUS_KM = 6371;

function miller(latitude: number) {
	return (
		PROJECTION.millerScale *
		Math.log(
			Math.tan(
				QUARTER_TURN + PROJECTION.millerFactor * latitude * RADIANS_PER_DEGREE
			)
		)
	);
}

function inverseMiller(y: number) {
	return (
		(Math.atan(Math.exp(y / PROJECTION.millerScale)) - QUARTER_TURN) /
		PROJECTION.millerFactor /
		RADIANS_PER_DEGREE
	);
}

const NORTH = miller(PROJECTION.northLatitude);
const SPAN = NORTH - miller(PROJECTION.southLatitude);
const ASPECT = (FULL_TURN_DEGREES * RADIANS_PER_DEGREE) / SPAN;

function wrapLongitude(longitude: number) {
	return (
		((((longitude + HALF_TURN_DEGREES) % FULL_TURN_DEGREES) +
			FULL_TURN_DEGREES) %
			FULL_TURN_DEGREES) -
		HALF_TURN_DEGREES
	);
}

export function decodeLandMask() {
	const packed = Uint8Array.from(atob(WORLD_LAND_MASK.bits), (character) =>
		character.charCodeAt(0)
	);
	const mask = new Uint8Array(WORLD_LAND_MASK.width * WORLD_LAND_MASK.height);
	for (let index = 0; index < mask.length; index++) {
		const byte = packed[Math.floor(index / BITS_PER_BYTE)] ?? 0;
		if (byte & (1 << (index % BITS_PER_BYTE))) mask[index] = 1;
	}
	return mask;
}

export function sampleLand(mask: Uint8Array, [longitude, latitude]: GeoPoint) {
	const { width, height } = WORLD_LAND_MASK;
	const x =
		((wrapLongitude(longitude) + HALF_TURN_DEGREES) / FULL_TURN_DEGREES) *
			width -
		CENTER;
	const y =
		((HALF_TURN_DEGREES / 2 - latitude) / HALF_TURN_DEGREES) * height - CENTER;
	const left = Math.floor(x);
	const top = Math.max(0, Math.min(height - 1, Math.floor(y)));
	const bottom = Math.min(height - 1, top + 1);
	const fx = x - left;
	const fy = Math.max(0, Math.min(1, y - top));
	const at = (column: number, row: number) =>
		mask[row * width + (((column % width) + width) % width)];
	const upper = at(left, top) * (1 - fx) + at(left + 1, top) * fx;
	const lower = at(left, bottom) * (1 - fx) + at(left + 1, bottom) * fx;
	return upper * (1 - fy) + lower * fy;
}

export function geoDistance(
	[fromLongitude, fromLatitude]: GeoPoint,
	[toLongitude, toLatitude]: GeoPoint
) {
	const a = fromLatitude * RADIANS_PER_DEGREE;
	const b = toLatitude * RADIANS_PER_DEGREE;
	const deltaLatitude = b - a;
	const deltaLongitude = (toLongitude - fromLongitude) * RADIANS_PER_DEGREE;
	const h =
		Math.sin(deltaLatitude / 2) ** 2 +
		Math.cos(a) * Math.cos(b) * Math.sin(deltaLongitude / 2) ** 2;
	return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function createWorldMap(width: number, height: number) {
	const fit = width < FIT.narrowBelow ? FIT.narrow : FIT.wide;
	const mapWidth = width * fit.scale;
	const mapHeight = mapWidth / ASPECT;
	const left = width * fit.left;
	const top = height * fit.top;
	const pixelsPerDegree = mapWidth / FULL_TURN_DEGREES;

	const narrowing = (v: number) => 1 - CURVE.narrowing * (1 - v);
	const drop = (c: number) => CURVE.bend * (EDGE_SPAN * c) ** 2;

	function project([longitude, latitude]: GeoPoint) {
		const mx =
			(wrapLongitude(longitude - PROJECTION.centerLongitude) +
				HALF_TURN_DEGREES) /
			FULL_TURN_DEGREES;
		const my = (NORTH - miller(latitude)) / SPAN;
		const u = (left + mx * mapWidth) / width;
		const v = (top + my * mapHeight) / height;
		const c = u - CENTER;
		return [
			(CENTER + c * narrowing(v)) * width,
			(v + drop(c)) * height,
		] as const;
	}

	function unproject(x: number, y: number): GeoPoint | null {
		const bentU = x / width;
		const bentV = y / height;
		let v = bentV;
		let c = bentU - CENTER;
		for (let step = 0; step < PROJECTION.inverseSteps; step++) {
			c = (bentU - CENTER) / narrowing(v);
			v = bentV - drop(c);
		}
		const mx = ((CENTER + c) * width - left) / mapWidth;
		const my = (v * height - top) / mapHeight;
		if (mx < 0 || mx > 1 || my < 0 || my > 1) return null;
		return [
			wrapLongitude(
				mx * FULL_TURN_DEGREES - HALF_TURN_DEGREES + PROJECTION.centerLongitude
			),
			inverseMiller(NORTH - my * SPAN),
		];
	}

	return { project, unproject, pixelsPerDegree };
}

export type WorldMap = ReturnType<typeof createWorldMap>;
