/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glslFloat } from '@/components/landing/visuals/webgl/glsl-chunks';
import { COIN, FLOOR, LENS, SPILL } from './usdc-config';

const MARK_SPAN = glslFloat(COIN.ring[0] * 1.5);
const MARK_RADIUS = glslFloat(COIN.ring[0] * 0.76);
const MARK_STEP = glslFloat(2 / COIN.markSize);
const FLOOR_PITCH = Math.atan(FLOOR.horizon * FLOOR.tanHalf);
const SIN_PITCH = glslFloat(Math.sin(FLOOR_PITCH));
const COS_PITCH = glslFloat(Math.cos(FLOOR_PITCH));

const FLOOR_GLSL = /* glsl */ `
uniform float u_floorAspect;
uniform float u_floorTime;
uniform float u_floorCopyFade;

float floorHash(vec2 cell) {
	return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 floorField(vec2 ndc) {
	vec3 ray = vec3(ndc.x * u_floorAspect * ${glslFloat(FLOOR.tanHalf)}, ndc.y * ${glslFloat(FLOOR.tanHalf)}, -1.0);
	float rawDown = ${SIN_PITCH} - ray.y * ${COS_PITCH};
	float down = max(rawDown, 0.002);
	float reach = ${glslFloat(FLOOR.height)} / down;
	vec2 ground = vec2(ray.x, -ray.y * ${SIN_PITCH} - ${COS_PITCH}) * reach;
	vec2 grid = ground / ${glslFloat(FLOOR.tile)} + vec2(0.0, u_floorTime * ${glslFloat(FLOOR.drift)});
	vec2 cell = floor(grid);
	vec2 local = abs(fract(grid) - 0.5);
	vec2 footprint = fwidth(grid);
	float blur = max(footprint.x, footprint.y);
	float tile = 1.0 - smoothstep(${glslFloat(FLOOR.tileHalf)} - blur, ${glslFloat(FLOOR.tileHalf)} + blur, max(local.x, local.y));
	float detail = 1.0 - smoothstep(${glslFloat(FLOOR.detailFrom)}, ${glslFloat(FLOOR.detailTo)}, blur);
	tile = mix(${glslFloat(FLOOR.cover)}, tile, detail);
	float seed = floorHash(cell);
	float pulse = 0.5 + 0.5 * sin(u_floorTime * ${glslFloat(FLOOR.pulseRate)} * (0.6 + seed) + seed * 40.0);
	float lit = step(${glslFloat(FLOOR.litShare)}, seed) * pulse * detail;
	float mask = smoothstep(0.0, ${glslFloat(FLOOR.horizonSoft)}, rawDown) * exp(-reach * ${glslFloat(FLOOR.fog)});
	float toward = mix(${glslFloat(FLOOR.copyRest)}, 1.0, smoothstep(${glslFloat(FLOOR.copyFrom)}, ${glslFloat(FLOOR.copyTo)}, ndc.x));
	float copy = mix(1.0, toward, u_floorCopyFade);
	return vec2(tile * (${glslFloat(FLOOR.base)} + lit * ${glslFloat(FLOOR.lit)}), mask * copy);
}
`;

export const COIN_VERTEX_SHADER = /* glsl */ `
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_localNormal;
varying vec3 v_tangentX;
varying vec3 v_tangentZ;
varying vec4 v_clip;

void main() {
	v_local = position;
	v_localNormal = normal;
	v_normal = normalize(normalMatrix * normal);
	v_tangentX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
	v_tangentZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
	vec4 view = modelViewMatrix * vec4(position, 1.0);
	v_position = view.xyz;
	gl_Position = projectionMatrix * view;
	v_clip = gl_Position;
}
`;

export const COIN_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D u_mark;
uniform vec2 u_ndcPerUnit;
uniform float u_markDepth;
uniform float u_dim;
uniform float u_faceLow;
uniform float u_faceHigh;
uniform vec3 u_key;
uniform vec3 u_strip;
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_localNormal;
varying vec3 v_tangentX;
varying vec3 v_tangentZ;
varying vec4 v_clip;

${FLOOR_GLSL}

void main() {
	vec3 normal = normalize(v_normal);
	vec3 view = normalize(-v_position);
	float radius = length(v_local.xz);
	float faceness = smoothstep(0.9, 0.99, abs(v_localNormal.y));

	if (faceness > 0.5 && radius < ${MARK_RADIUS}) {
		vec2 uv = v_local.xz / ${MARK_SPAN} + 0.5;
		uv.y = 1.0 - uv.y;
		float slopeX = texture2D(u_mark, uv + vec2(${MARK_STEP}, 0.0)).r - texture2D(u_mark, uv - vec2(${MARK_STEP}, 0.0)).r;
		float slopeZ = texture2D(u_mark, uv - vec2(0.0, ${MARK_STEP})).r - texture2D(u_mark, uv + vec2(0.0, ${MARK_STEP})).r;
		float side = sign(v_localNormal.y);
		normal = normalize(normal - (v_tangentX * slopeX * side + v_tangentZ * slopeZ) * u_markDepth);
	}

	float facing = clamp(dot(normal, view), 0.0, 1.0);
	float fresnel = pow(1.0 - facing, 2.6);
	vec3 reflected = reflect(-view, normal);
	float keyAlign = max(dot(reflected, normalize(u_key)), 0.0);
	float key = pow(keyAlign, 28.0);
	float soft = pow(keyAlign, 4.0);
	float strip = smoothstep(0.16, 0.0, abs(dot(reflected, normalize(u_strip)))) * smoothstep(-0.2, 0.4, reflected.z);

	vec3 radial = v_tangentX * v_local.x + v_tangentZ * v_local.z;
	float toward = dot(normalize(radial.xy + 1e-4), -normalize(u_key.xy));
	float split = smoothstep(-0.1, 0.1, dot(radial.xy, normalize(vec2(1.0, -0.55))) + 0.12);
	float body = mix(u_faceLow, u_faceHigh, split) + 0.06 * smoothstep(-1.0, 1.0, radial.y);
	float innerRim = smoothstep(0.7, 0.95, radius) * (0.12 + 0.42 * smoothstep(-0.3, 1.0, toward));
	float sideness = 1.0 - smoothstep(0.1, 0.4, abs(v_localNormal.y));
	float bevelness = clamp(1.0 - faceness - sideness, 0.0, 1.0);

	vec2 ndc = v_clip.xy / v_clip.w;
	vec2 bend = (normal.xy - view.xy) * ${glslFloat(LENS.refract)} - radial.xy * u_ndcPerUnit * ${glslFloat(LENS.magnify)};
	vec2 seen = floorField(ndc + bend - vec2(0.0, ${glslFloat(LENS.lookDown)}));
	float face = body * ${glslFloat(LENS.faceKeep)} + innerRim + seen.x * seen.y * ${glslFloat(LENS.seen)};
	float rim = 0.6 + 0.18 * soft + 0.12 * sin(atan(v_local.z, v_local.x) * 3.0 + soft * 4.0);
	float bevel = 0.8 + 0.25 * soft;
	float base = face * faceness + rim * sideness + bevel * bevelness;
	float light = base + fresnel * 0.3 + key * 0.45 + strip * 0.5;
	gl_FragColor = vec4(light * u_dim, 0.0, 1.0, 1.0);
}
`;

export const FLOOR_VERTEX_SHADER = /* glsl */ `
varying vec4 v_clip;

void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
	v_clip = gl_Position;
}
`;

export const FLOOR_FRAGMENT_SHADER = /* glsl */ `
uniform vec4 u_spill[${SPILL.maxCoins}];
uniform int u_spillCount;
varying vec4 v_clip;

${FLOOR_GLSL}

void main() {
	vec2 ndc = v_clip.xy / v_clip.w;
	vec2 field = floorField(ndc);
	float spill = 0.0;
	if (field.y > 0.004) {
		for (int index = 0; index < ${SPILL.maxCoins}; index++) {
			if (index >= u_spillCount) break;
			vec4 coin = u_spill[index];
			vec2 offset = (ndc - coin.xy) / vec2(coin.z, coin.z * u_floorAspect * ${glslFloat(SPILL.squash)});
			float spread = dot(offset, offset);
			if (coin.w <= 0.0 || spread > ${glslFloat(SPILL.cutoff)}) continue;
			spread = sqrt(spread);
			float ring = exp(-pow((spread - ${glslFloat(SPILL.ring)}) / ${glslFloat(SPILL.ringWidth)}, 2.0));
			float core = exp(-spread * spread * 4.0) * ${glslFloat(SPILL.core)};
			spill += (ring + core) * coin.w;
		}
	}
	gl_FragColor = vec4(min(spill, 1.0) * field.y * ${glslFloat(SPILL.gain)}, field.x * field.y, 0.0, 1.0);
}
`;
