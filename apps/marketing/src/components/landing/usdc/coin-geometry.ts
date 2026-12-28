/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CanvasTexture, LatheGeometry, NoColorSpace, Vector2 } from 'three';
import { COIN } from './usdc-config';

const RADIUS = 1;
const AXIS_OFFSET = 0.0001;
const QUARTER_TURN = Math.PI / 2;

function bevelArc(centerX: number, centerY: number, from: number) {
	return Array.from({ length: COIN.bevelSteps + 1 }, (_, step) => {
		const angle = from + (QUARTER_TURN * step) / COIN.bevelSteps;
		return new Vector2(
			centerX + Math.cos(angle) * COIN.bevel,
			centerY + Math.sin(angle) * COIN.bevel
		);
	});
}

function raisedRing(height: number, direction: number) {
	const [inner, outer] = COIN.ring;
	const middle = (inner + outer) / 2;
	const half = (outer - inner) / 2;
	return Array.from({ length: COIN.ringSteps + 1 }, (_, step) => {
		const x = inner + ((outer - inner) * step) / COIN.ringSteps;
		const bump = Math.cos(((x - middle) / half) * QUARTER_TURN) ** 2;
		return new Vector2(x, height + direction * COIN.ringHeight * bump);
	});
}

export function createCoinGeometry() {
	const half = COIN.halfThickness;
	const edge = RADIUS - COIN.bevel;
	const profile = [
		new Vector2(AXIS_OFFSET, -half),
		...raisedRing(-half, -1),
		...bevelArc(edge, -half + COIN.bevel, -QUARTER_TURN),
		...bevelArc(edge, half - COIN.bevel, 0),
		...raisedRing(half, 1).reverse(),
		new Vector2(AXIS_OFFSET, half),
	];
	const geometry = new LatheGeometry(profile, COIN.segments);
	geometry.computeVertexNormals();
	return geometry;
}

export function createMarkTexture(fontFamily: string) {
	const canvas = document.createElement('canvas');
	canvas.width = COIN.markSize;
	canvas.height = COIN.markSize;
	const context = canvas.getContext('2d');
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = NoColorSpace;
	const draw = () => {
		if (!context) return;
		const center = COIN.markSize / 2;
		context.filter = 'none';
		context.fillStyle = 'black';
		context.fillRect(0, 0, COIN.markSize, COIN.markSize);
		context.filter = `blur(${COIN.markBlur}px)`;
		context.fillStyle = 'white';
		context.font = `600 ${COIN.markFontSize}px ${fontFamily}`;
		context.textAlign = 'center';
		context.textBaseline = 'middle';
		context.fillText('$', center, center + COIN.markOffset);
		texture.needsUpdate = true;
	};
	draw();
	void document.fonts.ready.then(draw);
	return texture;
}
