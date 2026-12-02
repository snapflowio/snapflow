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
	HASH_GLSL,
	SIMPLEX_NOISE_GLSL,
} from '../webgl/glsl-chunks';
import {
	CAMERA,
	LISTING,
	PLATE,
	POOL,
	SHADING,
	SIGN,
	SKY,
	STALL,
	STREET,
	STRING_LIGHTS,
	VIGNETTE,
} from './night-market-config';

type Vector = readonly [number, number, number];

const NO_HIT = 100000;
const HALF_FRACTION = 0.5;
const RAY_GUARD = 0.00001;
const RIGHT_SIDE = 1;
const Kind = { STALL: 1, AWNING: 2, VALANCE: 3 } as const;

function normalize([x, y, z]: Vector): Vector {
	const length = Math.hypot(x, y, z);
	return [x / length, y / length, z / length];
}

function cross(a: Vector, b: Vector): Vector {
	return [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0],
	];
}

function glslVector(vector: Vector) {
	return `vec3(${vector.map(f).join(', ')})`;
}

const FORWARD = normalize([
	Math.cos(CAMERA.pitch) * Math.cos(CAMERA.yaw),
	Math.sin(CAMERA.pitch),
	Math.cos(CAMERA.pitch) * Math.sin(CAMERA.yaw),
]);
const RIGHT = normalize(cross(FORWARD, [0, 1, 0]));
const UP = cross(RIGHT, FORWARD);

const ROW_NEAR = STREET.halfWidth - STALL.awningDepth;
const ROW_FAR = STREET.halfWidth + STALL.setbackVariation + STALL.depth;

export const nightMarketFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_ink;
uniform vec3 u_night;
uniform vec3 u_nightBright;
uniform vec3 u_brand;
uniform vec3 u_brandBright;
uniform vec3 u_paper;
uniform vec3 u_light;

${HASH_GLSL}
${SIMPLEX_NOISE_GLSL}
${BAYER_GLSL}

vec3 rampColor(float level) {
	if (level < 0.5) return u_ink;
	if (level < 1.5) return u_night;
	if (level < 2.5) return u_nightBright;
	if (level < 3.5) return u_brand;
	if (level < 4.5) return u_brandBright;
	return u_paper;
}

vec3 dithered(float level, float threshold) {
	float clamped = clamp(level, 0.0, ${f(SHADING.maxLevel)});
	float base = floor(clamped);
	return threshold < fract(clamped) ? rampColor(base + 1.0) : rampColor(base);
}

bool covers(float coverage, float threshold) {
	return threshold < coverage;
}

float stallPresent(float cell, float side) {
	return step(${f(STALL.emptyChance)}, hash(vec2(cell * 1.37, side + 3.1)));
}

float stallHeight(float cell, float side) {
	return mix(${f(STALL.minHeight)}, ${f(STALL.maxHeight)}, hash(vec2(cell + 0.71, side * 2.3)));
}

float stallSetback(float cell, float side) {
	return hash(vec2(cell * 0.53 + 9.1, side)) * ${f(STALL.setbackVariation)};
}

vec2 stallSpan(float cell, float side) {
	float left = ${f(STALL.minGap)} + hash(vec2(cell * 3.1, side + 0.4)) * ${f(STALL.gapVariation)};
	float right = ${f(STALL.minGap)} + hash(vec2(cell * 2.2, side + 6.7)) * ${f(STALL.gapVariation)};
	return vec2(cell * ${f(STREET.pitch)} + left, (cell + 1.0) * ${f(STREET.pitch)} - right);
}

float listing(float cell, float side, float cameraX) {
	if (stallPresent(cell, side) < 0.5) return 0.0;
	if (hash(vec2(cell * 2.71 + side, 5.3)) < ${f(STALL.unlistedChance)}) return 0.0;
	float listedAt = cell * ${f(STREET.pitch)} + hash(vec2(cell, side * 3.3 + 1.1)) * ${f(LISTING.jitterDistance)};
	float age = (cameraX + ${f(LISTING.leadDistance)} - listedAt) / ${f(CAMERA.dollySpeed)};
	if (age < 0.0) return 0.0;
	if (age < ${f(LISTING.flickerSeconds)}) {
		return step(${f(LISTING.flickerDuty)}, hash(vec2(floor(age * ${f(LISTING.flickerRate)}), cell + side)));
	}
	return 1.0;
}

float boxHit(vec3 origin, vec3 ray, vec3 boxMin, vec3 boxMax, out vec3 normal) {
	vec3 t0 = (boxMin - origin) / ray;
	vec3 t1 = (boxMax - origin) / ray;
	vec3 tNear = min(t0, t1);
	vec3 tFar = max(t0, t1);
	float enter = max(max(tNear.x, tNear.y), tNear.z);
	float leave = min(min(tFar.x, tFar.y), tFar.z);
	normal = vec3(0.0);
	if (enter >= leave || leave <= 0.0 || enter <= 0.0) return ${f(NO_HIT)};
	if (enter == tNear.x) normal = vec3(-sign(ray.x), 0.0, 0.0);
	else if (enter == tNear.y) normal = vec3(0.0, -sign(ray.y), 0.0);
	else normal = vec3(0.0, 0.0, -sign(ray.z));
	return enter;
}

void traceRow(vec3 origin, vec3 ray, float side, inout float hitT, inout vec3 hitNormal, inout vec3 hitInfo) {
	float zNear = side * ${f(ROW_NEAR)};
	float zFar = side * ${f(ROW_FAR)};
	float tA = (zNear - origin.z) / ray.z;
	float tB = (zFar - origin.z) / ray.z;
	float tEnter = max(min(tA, tB), 0.0);
	float tLeave = min(max(tA, tB), ${f(STREET.maxDistance)});
	if (tEnter >= tLeave || tEnter >= hitT) return;
	float direction = ray.x >= 0.0 ? 1.0 : -1.0;
	float cell = floor((origin.x + ray.x * tEnter) / ${f(STREET.pitch)});
	float lastCell = floor((origin.x + ray.x * tLeave) / ${f(STREET.pitch)});
	for (int index = 0; index < ${STREET.maxCells}; index++) {
		if ((cell - lastCell) * direction > 0.0) break;
		if (stallPresent(cell, side) > 0.5) {
			vec2 span = stallSpan(cell, side);
			float front = side * (${f(STREET.halfWidth)} + stallSetback(cell, side));
			float back = front + side * ${f(STALL.depth)};
			float outer = front - side * ${f(STALL.awningDepth)};
			vec3 normal;
			float t = boxHit(origin, ray,
				vec3(span.x, 0.0, min(front, back)),
				vec3(span.y, stallHeight(cell, side), max(front, back)), normal);
			if (t < hitT) { hitT = t; hitNormal = normal; hitInfo = vec3(cell, side, ${f(Kind.STALL)}); }
			t = boxHit(origin, ray,
				vec3(span.x, ${f(STALL.awningHeight - STALL.awningThickness)}, min(front, outer)),
				vec3(span.y, ${f(STALL.awningHeight)}, max(front, outer)), normal);
			if (t < hitT) { hitT = t; hitNormal = normal; hitInfo = vec3(cell, side, ${f(Kind.AWNING)}); }
			float lip = outer + side * ${f(STALL.awningThickness)};
			t = boxHit(origin, ray,
				vec3(span.x, ${f(STALL.awningHeight - STALL.awningDrop)}, min(outer, lip)),
				vec3(span.y, ${f(STALL.awningHeight)}, max(outer, lip)), normal);
			if (t < hitT) { hitT = t; hitNormal = normal; hitInfo = vec3(cell, side, ${f(Kind.VALANCE)}); }
			if (hitT < ${f(NO_HIT)}) return;
		}
		cell += direction;
	}
}

float stripes(float across) {
	return mod(floor(across * ${f(STALL.awningStripes)}), 2.0);
}

float frontLevel(vec3 point, float cell, float side, float lit, float threshold, out bool glowing, out bool plate) {
	vec2 span = stallSpan(cell, side);
	float across = (point.x - span.x) / (span.y - span.x);
	float height = stallHeight(cell, side);
	glowing = false;
	plate = false;
	if (point.y < ${f(STALL.counterTop)}) {
		if (across > ${f(PLATE.left)} && across < ${f(PLATE.right)} &&
			point.y > ${f(PLATE.bottom)} && point.y < ${f(PLATE.top)}) {
			plate = covers(lit, threshold);
			return ${f(SHADING.plateDark)};
		}
		float plank = step(fract(point.y / ${f(STALL.plankPitch)}), ${f(SHADING.rimWidth * 3)});
		return ${f(SHADING.counter)} - plank * ${f(SHADING.plank)} + lit * ${f(SHADING.rimLift)};
	}
	if (point.y < ${f(STALL.awningHeight - STALL.awningThickness)}) {
		if (across < ${f(SIGN.insetX * HALF_FRACTION)} || across > ${f(1 - SIGN.insetX * HALF_FRACTION)}) {
			return ${f(SHADING.front)};
		}
		float rise = (point.y - ${f(STALL.counterTop)}) / ${f(STALL.awningHeight - STALL.counterTop)};
		float level = mix(${f(SHADING.interiorDark)}, ${f(SHADING.interiorLit)} + rise * ${f(SHADING.interiorLift)}, lit);
		vec2 goods = vec2(floor(across * ${f(STALL.goodsColumns)}), floor((point.y - ${f(STALL.counterTop)}) / ${f(STALL.shelfPitch)}));
		float stacked = fract((point.y - ${f(STALL.counterTop)}) / ${f(STALL.shelfPitch)});
		if (hash(goods + vec2(cell * 7.7, side)) < ${f(STALL.goodsChance)} && stacked < ${f(STALL.goodsChance)}) {
			level -= ${f(SHADING.goodsDim)} * lit;
		}
		return level;
	}
	if (point.y > ${f(STALL.awningHeight + SIGN.bottomGap)} && point.y < height - ${f(SIGN.topGap)} &&
		across > ${f(SIGN.insetX)} && across < ${f(1 - SIGN.insetX)}) {
		vec2 board = vec2(
			(across - ${f(SIGN.insetX)}) / ${f(1 - SIGN.insetX * 2)},
			(point.y - ${f(STALL.awningHeight + SIGN.bottomGap)}) / (height - ${f(STALL.awningHeight + SIGN.bottomGap + SIGN.topGap)})
		) * vec2(${f(SIGN.columns)}, ${f(SIGN.rows)});
		vec2 block = floor(board);
		vec2 inside = fract(board);
		bool filled = hash(block + vec2(cell * 4.3, side * 1.9)) < ${f(SIGN.blockChance)} &&
			min(inside.x, inside.y) > ${f(SIGN.blockGap)} && max(inside.x, inside.y) < ${f(1 - SIGN.blockGap)};
		if (filled) glowing = covers(lit, threshold);
		return ${f(SHADING.signBoard)} + (filled ? ${f(SHADING.rimLift)} : 0.0);
	}
	float rim = step(height - point.y, ${f(SHADING.rimWidth * 2)});
	return ${f(SHADING.front)} + rim * ${f(SHADING.rimLift)};
}

float awningLevel(vec3 point, vec3 normal, float cell, float side, float lit) {
	vec2 span = stallSpan(cell, side);
	float across = (point.x - span.x) / (span.y - span.x);
	if (normal.y < -0.5) return ${f(SHADING.awningUnderside)} + lit * ${f(SHADING.awningLitLift)};
	float level = mix(${f(SHADING.awningLow)}, ${f(SHADING.awningHigh)}, stripes(across));
	return level + lit * ${f(SHADING.awningLitLift)} * stripes(across);
}

float groundLevel(vec3 point, float cameraX) {
	float side = ${f(RIGHT_SIDE)};
	float across = point.z;
	float level = ${f(STREET.cobbleLevel)};
	vec2 stone = vec2(point.x / ${f(STREET.cobbleWidth)}, point.z / ${f(STREET.cobbleDepth)});
	stone.x += mod(floor(stone.y), 2.0) * 0.5;
	vec2 seam = abs(fract(stone) - 0.5);
	if (max(seam.x, seam.y) > 0.5 - ${f(STREET.cobbleSeam)}) level -= ${f(STREET.cobbleLevel)};
	if (across > ${f(STREET.halfWidth - STREET.curbOffset)}) level = ${f(STREET.curbLevel)};
	float cell = floor(point.x / ${f(STREET.pitch)});
	float lit = listing(cell, side, cameraX);
	float along = (point.x - (cell + 0.5) * ${f(STREET.pitch)}) / (${f(POOL.reachAlong)} * ${f(STREET.pitch)});
	float outward = (across - (${f(STREET.halfWidth)} - ${f(POOL.offset)})) / ${f(POOL.reachAcross)};
	return level + lit * exp(-(along * along + outward * outward)) * ${f(POOL.strength)};
}

float stringLights(vec3 origin, vec3 ray, float side, float hitT, float cameraX, float threshold, out vec3 color) {
	color = u_ink;
	float plane = side * (${f(STREET.halfWidth)} - ${f(STRING_LIGHTS.inset)});
	float t = (plane - origin.z) / ray.z;
	if (t <= 0.0 || t >= hitT) return ${f(NO_HIT)};
	vec3 point = origin + ray * t;
	float pixel = t * ${f(STRING_LIGHTS.pixelGrowth)} / (${f(CAMERA.focalLength)} * u_resolution.y);
	float span = fract(point.x / ${f(STREET.pitch)});
	float wire = ${f(STRING_LIGHTS.height)} - ${f(STRING_LIGHTS.sag)} * 4.0 * span * (1.0 - span);
	float bulbX = (floor(point.x / ${f(STRING_LIGHTS.bulbSpacing)}) + 0.5) * ${f(STRING_LIGHTS.bulbSpacing)};
	float bulbSpan = fract(bulbX / ${f(STREET.pitch)});
	float bulbY = ${f(STRING_LIGHTS.height)} - ${f(STRING_LIGHTS.sag)} * 4.0 * bulbSpan * (1.0 - bulbSpan) - ${f(STRING_LIGHTS.bulbRadius)};
	float fog = smoothstep(${f(STREET.fogNear)}, ${f(STREET.fogFar)}, t);
	if (length(point.xy - vec2(bulbX, bulbY)) < max(${f(STRING_LIGHTS.bulbRadius)}, pixel)) {
		float lit = listing(floor(bulbX / ${f(STREET.pitch)}), side, cameraX);
		if (covers(lit * (1.0 - fog), threshold)) color = u_light;
		else color = dithered(mix(${f(SHADING.bulbDark)}, ${f(SHADING.far)}, fog), threshold);
		return t;
	}
	if (abs(point.y - wire) < max(${f(STRING_LIGHTS.wireThickness)}, pixel * 0.5)) {
		color = dithered(mix(${f(SHADING.wire)}, ${f(SHADING.far)}, fog), threshold);
		return t;
	}
	return ${f(NO_HIT)};
}

void main() {
	vec2 pixel = floor(gl_FragCoord.xy);
	vec2 uv = (pixel + 0.5) / u_resolution;
	float aspect = max(u_resolution.x / u_resolution.y, ${f(CAMERA.minimumAspect)});
	float threshold = bayer4(pixel) + ${f(BAYER_CELL_OFFSET)};
	float cameraX = u_time * ${f(CAMERA.dollySpeed)};

	vec3 origin = vec3(cameraX, ${f(CAMERA.height)}, -${f(CAMERA.lateral)});
	vec3 ray = normalize(
		${glslVector(FORWARD)} * ${f(CAMERA.focalLength)} +
		${glslVector(RIGHT)} * (uv.x - 0.5) * aspect +
		${glslVector(UP)} * (uv.y - 0.5)
	);
	ray += vec3(${f(RAY_GUARD)});

	float hitT = ${f(NO_HIT)};
	vec3 hitNormal = vec3(0.0);
	vec3 hitInfo = vec3(0.0);
	traceRow(origin, ray, ${f(RIGHT_SIDE)}, hitT, hitNormal, hitInfo);

	float groundT = ray.y < 0.0 ? -origin.y / ray.y : ${f(NO_HIT)};
	vec3 color = u_ink;
	if (hitT < groundT && hitT < ${f(NO_HIT)}) {
		vec3 point = origin + ray * hitT;
		float cell = hitInfo.x;
		float side = hitInfo.y;
		float lit = listing(cell, side, cameraX);
		float fog = smoothstep(${f(STREET.fogNear)}, ${f(STREET.fogFar)}, hitT);
		float level;
		bool glowing = false;
		bool plate = false;
		if (hitInfo.z > ${f(Kind.STALL + HALF_FRACTION)}) {
			level = awningLevel(point, hitNormal, cell, side, lit);
		} else if (hitNormal.y > 0.5) {
			level = ${f(SHADING.roof)};
		} else if (abs(hitNormal.x) > 0.5) {
			level = ${f(SHADING.side)};
		} else {
			level = frontLevel(point, cell, side, lit, threshold, glowing, plate);
		}
		color = dithered(mix(level, ${f(SHADING.far)}, fog), threshold);
		if (glowing && covers(1.0 - fog, threshold)) color = u_light;
		if (plate && covers(1.0 - fog, threshold)) color = u_paper;
	} else if (groundT < ${f(NO_HIT)}) {
		vec3 point = origin + ray * groundT;
		float fog = smoothstep(${f(STREET.fogNear)}, ${f(STREET.fogFar)}, groundT);
		color = dithered(mix(groundLevel(point, cameraX), ${f(SHADING.far)}, fog), threshold);
		hitT = groundT;
	} else {
		float haze = exp(-max(ray.y, 0.0) * ${f(SKY.hazeFalloff)}) * ${f(SKY.hazeStrength)};
		color = covers(haze, threshold) ? u_night : u_ink;
	}

	vec3 lights;
	if (stringLights(origin, ray, ${f(RIGHT_SIDE)}, hitT, cameraX, threshold, lights) < ${f(NO_HIT)}) color = lights;

	vec2 fromCenter = (uv - vec2(0.5, ${f(VIGNETTE.centerY)})) / vec2(${f(VIGNETTE.radiusX)}, ${f(VIGNETTE.radiusY)});
	float ragged = snoise(uv * vec2(aspect, 1.0) * ${f(VIGNETTE.noiseScale)}) * ${f(VIGNETTE.noiseAmount)};
	float blend = 1.0 - smoothstep(${f(VIGNETTE.inner)}, 1.0, length(fromCenter) + ragged);
	blend *= smoothstep(0.0, ${f(VIGNETTE.guard)}, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
	if (!covers(blend, threshold)) color = u_ink;

	gl_FragColor = vec4(color, 1.0);
}
`;
