/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BAYER_CELL_OFFSET } from '@/components/landing/visuals/dither-style';
import {
	BAYER_GLSL,
	glslFloat as f,
	SIMPLEX_NOISE_GLSL,
} from '@/components/landing/visuals/webgl/glsl-chunks';
import { CURTAIN } from './story-config';

export const storyCurtainUniformNames = [
	'u_resolution',
	'u_phase',
	'u_color',
	'u_edge',
	'u_ink',
	'u_shelf',
	'u_shelfStrength',
] as const;

export const storyCurtainFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_phase;
uniform vec3 u_color;
uniform vec3 u_edge;
uniform vec3 u_ink;
uniform vec4 u_shelf;
uniform float u_shelfStrength;

${SIMPLEX_NOISE_GLSL}
${BAYER_GLSL}

float frontLine(float progress) {
	return mix(-${f(CURTAIN.spread)}, 1.0 + ${f(CURTAIN.spread + CURTAIN.overshoot)}, progress);
}

float behind(float front, float position) {
	return clamp((front - position) / ${f(CURTAIN.spread)} + 0.5, 0.0, 1.0);
}

void main() {
	vec2 uv = gl_FragCoord.xy / u_resolution;
	float aspect = u_resolution.x / u_resolution.y;
	vec2 point = vec2(uv.x * aspect, uv.y);
	float grain = snoise(point * ${f(CURTAIN.noiseScale)}) * ${f(CURTAIN.noiseAmount)};
	float position = uv.y + grain;
	float rising = behind(frontLine(clamp(u_phase, 0.0, 1.0)), position);
	float clearing = behind(frontLine(clamp(u_phase - 1.0, 0.0, 1.0)), position);
	float cover = rising - clearing;
	float edge = max(rising * (1.0 - rising), clearing * (1.0 - clearing)) * ${f(CURTAIN.edgeGain)};

	vec2 box = abs((uv - u_shelf.xy) * vec2(aspect, 1.0)) - u_shelf.zw * vec2(aspect, 1.0);
	float outside = length(max(box, 0.0)) + grain * ${f(CURTAIN.shelfFalloff)};
	float shelf = (1.0 - smoothstep(0.0, ${f(CURTAIN.shelfFalloff)}, outside)) * u_shelfStrength;

	float threshold = bayer4(gl_FragCoord.xy) + ${f(BAYER_CELL_OFFSET)};
	if (cover > threshold) {
		gl_FragColor = vec4(edge > threshold ? u_edge : u_color, 1.0);
	} else if (shelf > threshold) {
		gl_FragColor = vec4(u_ink, 1.0);
	} else {
		gl_FragColor = vec4(0.0);
	}
}
`;
