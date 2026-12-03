/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BAYER_CELL_OFFSET,
	BAYER_OCTAVES,
	BAYER_QUADRANTS,
	DITHER_PALETTE,
	ENVIRONMENT_TONE_TOKENS,
	ENVIRONMENT_UNIFORM,
	ORGANIC_NOISE,
	POWER_ON,
	SIGNAL_MASK_PHASE,
	SIGNAL_UNIFORM,
	TONE,
} from '@/components/landing/visuals/dither-style';

const HALF_STEP = 0.5;

export const FULLSCREEN_VERTEX_SHADER = /* glsl */ `
attribute vec2 a_position;
void main() {
	gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const STAGE_VERTEX_SHADER = /* glsl */ `
void main() {
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const STAGE_VIEW_GLSL = /* glsl */ `
uniform vec2 u_resolution;
uniform vec2 u_viewOrigin;
uniform float u_viewRadius;
uniform float u_time;
uniform float u_progress;

vec2 viewCoord() {
	return gl_FragCoord.xy - u_viewOrigin;
}

vec4 viewColor(vec3 color) {
	vec2 halfSize = u_resolution * ${glslFloat(HALF_STEP)};
	vec2 corner = abs(viewCoord() - halfSize) - (halfSize - u_viewRadius);
	if (length(max(corner, 0.0)) > u_viewRadius) discard;
	return vec4(color, 1.0);
}
`;

export const SIMPLEX_NOISE_GLSL = /* glsl */ `
vec3 mod289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289v2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289v3(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
	const vec4 C = vec4(
		0.211324865405187,
		0.366025403784439,
		-0.577350269189626,
		0.024390243902439
	);
	vec2 i = floor(v + dot(v, C.yy));
	vec2 x0 = v - i + dot(i, C.xx);
	vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
	vec4 x12 = x0.xyxy + C.xxzz;
	x12.xy -= i1;
	i = mod289v2(i);
	vec3 p = permute(
		permute(i.y + vec3(0.0, i1.y, 1.0)) +
		i.x + vec3(0.0, i1.x, 1.0)
	);
	vec3 m = max(
		0.5 - vec3(
			dot(x0, x0),
			dot(x12.xy, x12.xy),
			dot(x12.zw, x12.zw)
		),
		0.0
	);
	m = m * m;
	m = m * m;
	vec3 x = 2.0 * fract(p * C.www) - 1.0;
	vec3 h = abs(x) - 0.5;
	vec3 ox = floor(x + 0.5);
	vec3 a0 = x - ox;
	m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
	vec3 g;
	g.x = a0.x * x0.x + h.x * x0.y;
	g.yz = a0.yz * x12.xz + h.yz * x12.yw;
	return 130.0 * dot(m, g);
}
`;

export const HASH_GLSL = /* glsl */ `
float hash(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}
`;

export function glslFloat(value: number) {
	return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

const BAYER_OCTAVE_SCALE = BAYER_QUADRANTS.length;
const BAYER_OCTAVE_WEIGHT = BAYER_OCTAVE_SCALE * BAYER_OCTAVE_SCALE;
const BAYER_QUADRANT_LEVELS = BAYER_QUADRANTS.flat().map((level) =>
	glslFloat(level / BAYER_OCTAVE_WEIGHT)
);

const BAYER_TERMS = Array.from(
	{ length: BAYER_OCTAVES },
	(_, octave) =>
		`bayer2(position * ${glslFloat(BAYER_OCTAVE_SCALE ** -octave)}) * ${glslFloat(BAYER_OCTAVE_WEIGHT ** -octave)}`
).join(' + ');

export const BAYER_GLSL = /* glsl */ `
float bayer2(vec2 position) {
	vec2 cell = mod(floor(position), ${glslFloat(BAYER_OCTAVE_SCALE)});
	return cell.y < ${glslFloat(HALF_STEP)}
		? (cell.x < ${glslFloat(HALF_STEP)} ? ${BAYER_QUADRANT_LEVELS[0]} : ${BAYER_QUADRANT_LEVELS[1]})
		: (cell.x < ${glslFloat(HALF_STEP)} ? ${BAYER_QUADRANT_LEVELS[2]} : ${BAYER_QUADRANT_LEVELS[3]});
}

float ditherThreshold(vec2 pixel) {
	vec2 position = pixel;
	return ${BAYER_TERMS} + ${glslFloat(BAYER_CELL_OFFSET)};
}

float organicThreshold(vec2 pixel) {
	return fract(${glslFloat(ORGANIC_NOISE.scale)} * fract(dot(pixel, vec2(${glslFloat(ORGANIC_NOISE.x)}, ${glslFloat(ORGANIC_NOISE.y)}))));
}

float surfaceThreshold(vec2 surface, float cellsPerUnit) {
	return ditherThreshold(floor(surface * cellsPerUnit));
}
`;

const [LUMA_RED, LUMA_GREEN, LUMA_BLUE] = POWER_ON.lumaWeights.map(glslFloat);

export const POWER_ON_GLSL = /* glsl */ `
uniform float u_reveal;

bool poweredOn(vec3 color, float threshold) {
	float luma = dot(color, vec3(${LUMA_RED}, ${LUMA_GREEN}, ${LUMA_BLUE}));
	float chroma = max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b);
	float priority = clamp(max(luma * ${glslFloat(POWER_ON.lumaGain)}, chroma * ${glslFloat(POWER_ON.chromaGain)}), 0.0, 1.0);
	return mix(1.0 - priority, threshold, ${glslFloat(POWER_ON.spread)}) < u_reveal;
}
`;

export const LIGHTING_GLSL = /* glsl */ `
float keyLight(vec3 normal, vec3 toLight, float ambient, float strength) {
	return ambient + strength * max(dot(normal, toLight), 0.0);
}

float rectDistance(vec2 point, vec2 center, vec2 halfSize) {
	vec2 outside = abs(point - center) - halfSize;
	return length(max(outside, 0.0)) + min(max(outside.x, outside.y), 0.0);
}

float contactOcclusion(float distance, float reach) {
	return 1.0 - smoothstep(0.0, reach, distance);
}

float signalSpill(float strength, vec3 offset, float falloff) {
	return strength * exp(-dot(offset, offset) * falloff);
}
`;

const LAST_TONE = ENVIRONMENT_TONE_TOKENS.length - 1;

const TONE_UNIFORMS = DITHER_PALETTE.map(
	([uniform]) => `uniform vec3 ${uniform};`
).join('\n');

const TONE_DEFINES = Object.entries(TONE)
	.flatMap(([name, index]) => [
		`#define TONE_${name.toUpperCase()} ${ENVIRONMENT_UNIFORM}${index}`,
		`#define SIGNAL_${name.toUpperCase()} ${SIGNAL_UNIFORM}${index}`,
	])
	.join('\n');

function toneLookup(uniform: string) {
	return [
		...Array.from(
			{ length: LAST_TONE },
			(_, index) =>
				`if (level < ${glslFloat(index + HALF_STEP)}) return ${uniform}${index};`
		),
		`return ${uniform}${LAST_TONE};`,
	].join('\n\t');
}

export const DITHER_TONE_GLSL = /* glsl */ `
${TONE_UNIFORMS}
${TONE_DEFINES}

${BAYER_GLSL}
${POWER_ON_GLSL}

vec3 toneColor(float level) {
	${toneLookup(ENVIRONMENT_UNIFORM)}
}

vec3 signalColor(float level) {
	${toneLookup(SIGNAL_UNIFORM)}
}

vec3 dithered(float level, float threshold) {
	float base = floor(level);
	return threshold < fract(level) ? toneColor(base + 1.0) : toneColor(base);
}

vec3 signalDithered(float level, float threshold) {
	float base = floor(level);
	return threshold < fract(level) ? signalColor(base + 1.0) : signalColor(base);
}

float signalMask(float threshold) {
	return fract(threshold + ${glslFloat(SIGNAL_MASK_PHASE)});
}

vec3 litDithered(float level, float signal, float threshold) {
	return signalMask(threshold) < signal
		? signalDithered(level, threshold)
		: dithered(level, threshold);
}

float toneCurve(float level, float strength) {
	float normalized = clamp(level / ${glslFloat(LAST_TONE)}, 0.0, 1.0);
	float shaped = normalized * normalized * (3.0 - 2.0 * normalized);
	return mix(normalized, shaped, strength) * ${glslFloat(LAST_TONE)};
}

bool covers(float coverage, float threshold) {
	return threshold < coverage;
}

vec3 powerOn(vec3 color, float threshold) {
	return poweredOn(color, threshold) ? color : TONE_INK;
}
`;
