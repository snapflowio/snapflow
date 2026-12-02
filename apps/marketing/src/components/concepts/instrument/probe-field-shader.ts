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
import { CLEAR_ZONE, FIELD, PROBE } from './probe-field-config';

export const probeFieldUniformNames = [
	'u_pointer',
	'u_strength',
	'u_clear',
] as const;

export const probeFieldFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec2 u_pointer;
uniform float u_strength;
uniform vec4 u_clear;
uniform vec3 u_base;
uniform vec3 u_shade;
uniform vec3 u_glint;

${SIMPLEX_NOISE_GLSL}
${BAYER_GLSL}

float clearMask(vec2 uv) {
	if (u_clear.z <= 0.0) return 0.0;
	vec2 offset = abs(uv - u_clear.xy) / max(u_clear.zw, vec2(1e-4));
	float edge = max(offset.x, offset.y);
	return 1.0 - smoothstep(1.0, 1.0 + ${f(CLEAR_ZONE.softness)}, edge);
}

void main() {
	vec2 uv = gl_FragCoord.xy / u_resolution;
	float aspect = u_resolution.x / u_resolution.y;
	vec2 point = vec2(uv.x * aspect, uv.y);
	float drift = u_time * ${f(FIELD.drift)};
	float broad = snoise(point * ${f(FIELD.scale)} + vec2(drift, drift * 0.5));
	float detail = snoise(point * ${f(FIELD.detailScale)} - vec2(drift * 0.5, drift));
	float field = mix(broad, detail, ${f(FIELD.detailWeight)}) * 0.5 + 0.5;
	float quiet = field * ${f(FIELD.gain)} + ${f(FIELD.lift)};

	vec2 fromPointer = gl_FragCoord.xy - u_pointer;
	float distanceCells = length(fromPointer) / ${f(PROBE.radiusCells)};
	float lens = exp(-distanceCells * distanceCells) * u_strength;
	float wave = fract(distanceCells * ${f(PROBE.ringDensity)} - u_time * ${f(PROBE.ringSpeed)});
	float ring = (1.0 - smoothstep(0.0, ${f(PROBE.ringWidth)}, abs(wave - 0.5))) * lens;

	float shield = 1.0 - clearMask(uv);
	float level = clamp((quiet + lens * ${f(PROBE.lensGain)} + ring * ${f(PROBE.ringGain)}) * shield, 0.0, 1.0) * ${f(FIELD.levels)};
	float threshold = bayer4(gl_FragCoord.xy) + ${f(BAYER_CELL_OFFSET)};
	float band = floor(level) + (fract(level) > threshold ? 1.0 : 0.0);
	vec3 color = band < 0.5 ? u_base : (band < 1.5 ? u_shade : u_glint);
	gl_FragColor = vec4(color, 1.0);
}
`;
