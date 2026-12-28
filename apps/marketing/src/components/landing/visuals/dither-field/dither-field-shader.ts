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
import { DITHER_FIELD, DITHER_FIELD_TONES } from './dither-field-config';

const HALF_STEP = 0.5;
const LAST_TONE = DITHER_FIELD_TONES.length - 1;

const FIELD_UNIFORMS = DITHER_FIELD_TONES.map(
	([uniform]) => `uniform vec3 ${uniform};`
).join('\n');

const FIELD_LOOKUP = DITHER_FIELD_TONES.slice(0, LAST_TONE)
	.map(
		([uniform], index) =>
			`if (level < ${f(index + HALF_STEP)}) return ${uniform};`
	)
	.join('\n\t');

export const ditherFieldFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
${FIELD_UNIFORMS}

${SIMPLEX_NOISE_GLSL}
${DITHER_TONE_GLSL}

vec3 fieldTone(float level) {
	${FIELD_LOOKUP}
	return ${DITHER_FIELD_TONES[LAST_TONE][0]};
}

float fbm(vec2 position) {
	float value = 0.0;
	float amplitude = 0.5;
	for (int octave = 0; octave < ${DITHER_FIELD.octaves}; octave++) {
		value += amplitude * snoise(position);
		position *= ${f(DITHER_FIELD.lacunarity)};
		amplitude *= ${f(DITHER_FIELD.gain)};
	}
	return value;
}

void main() {
	vec2 pixel = floor(gl_FragCoord.xy);
	vec2 uv = (pixel + 0.5) / u_resolution;
	float aspect = u_resolution.x / u_resolution.y;
	vec2 position = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * ${f(DITHER_FIELD.scale)};
	float time = u_time * ${f(DITHER_FIELD.drift)};
	vec2 warp = vec2(
		fbm(position + vec2(time, 0.0)),
		fbm(position + vec2(0.0, -time) + ${f(DITHER_FIELD.warp)})
	);
	float field = fbm(position + warp * ${f(DITHER_FIELD.warp)} + vec2(0.0, u_time * ${f(DITHER_FIELD.flow)}));
	float shaped = clamp(field * ${f(DITHER_FIELD.contrast)} * 0.5 + 0.5, 0.0, 1.0);
	vec2 centered = (uv - 0.5) * 2.0;
	float falloff = 1.0 - ${f(DITHER_FIELD.edgeFalloff)} * dot(centered, centered) * 0.5;
	float level = mix(${f(DITHER_FIELD.floorLevel)}, ${f(DITHER_FIELD.peakLevel)}, shaped * clamp(falloff, 0.0, 1.0));
	float base = floor(level);
	vec3 color = ditherThreshold(pixel) < fract(level) ? fieldTone(base + 1.0) : fieldTone(base);
	gl_FragColor = vec4(color, 1.0);
}
`;
