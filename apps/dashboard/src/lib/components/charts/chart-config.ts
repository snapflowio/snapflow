/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const COLOR_CHANNEL_MAX = 255;
const ALPHA_DECIMALS = 3;
const PROBE_CSS =
	'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;';

let normalizerContext: CanvasRenderingContext2D | null = null;

function normalizeColor(value: string): string {
	const raw = value.trim();
	if (!raw) return raw;
	if (!normalizerContext) {
		const canvas = document.createElement('canvas');
		canvas.width = 1;
		canvas.height = 1;
		normalizerContext = canvas.getContext('2d', { willReadFrequently: true });
	}
	if (!normalizerContext) return raw;
	normalizerContext.clearRect(0, 0, 1, 1);
	normalizerContext.fillStyle = '#000';
	normalizerContext.fillStyle = raw;
	normalizerContext.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0, a = 0] = normalizerContext.getImageData(
		0,
		0,
		1,
		1
	).data;
	return `rgba(${r}, ${g}, ${b}, ${(a / COLOR_CHANNEL_MAX).toFixed(ALPHA_DECIMALS)})`;
}

const RGBA_PATTERN = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)$/;

export function withAlpha(color: string, alpha: number): string {
	const match = RGBA_PATTERN.exec(color);
	if (!match) return color;
	const [, r, g, b] = match;
	return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(ALPHA_DECIMALS)})`;
}

export function readCssColor(container: HTMLElement, token: string): string {
	const probe = document.createElement('span');
	probe.style.cssText = PROBE_CSS;
	probe.style.color = token;
	container.appendChild(probe);
	const resolved = normalizeColor(getComputedStyle(probe).color);
	probe.remove();
	return resolved;
}
