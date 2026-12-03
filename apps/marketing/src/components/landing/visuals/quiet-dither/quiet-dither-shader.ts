/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DITHER_TONE_GLSL,
	glslFloat as f,
	SIMPLEX_NOISE_GLSL,
} from '../webgl/glsl-chunks';
import { FIELD } from './quiet-dither-config';

export const quietDitherFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;

${SIMPLEX_NOISE_GLSL}
${DITHER_TONE_GLSL}

void main() {
	vec2 uv = gl_FragCoord.xy / u_resolution;
	float aspect = u_resolution.x / u_resolution.y;
	vec2 point = vec2(uv.x * aspect, uv.y);
	float drift = u_time * ${f(FIELD.drift)};
	float broad = snoise(point * ${f(FIELD.scale)} + vec2(drift, -drift * ${f(FIELD.crossDrift)}));
	float detail = snoise(point * ${f(FIELD.detailScale)} - vec2(drift * ${f(FIELD.crossDrift)}, drift));
	float field = mix(broad, detail, ${f(FIELD.detailWeight)}) * 0.5 + 0.5;
	float fade = 1.0 - (1.0 - smoothstep(0.0, ${f(FIELD.floorFade)}, uv.y)) * ${f(FIELD.floorStrength)};
	float level = clamp((field * ${f(FIELD.gain)} + ${f(FIELD.lift)}) * fade, 0.0, 1.0) * ${f(FIELD.levels)};
	vec2 pixel = floor(gl_FragCoord.xy);
	vec3 color = dithered(level - ${f(FIELD.toneShift)}, organicThreshold(pixel));
	gl_FragColor = vec4(powerOn(color, ditherThreshold(pixel)), 1.0);
}
`;
