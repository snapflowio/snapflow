/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DITHER_STYLE } from '@/components/landing/visuals/dither-style';
import {
	DITHER_TONE_GLSL,
	glslFloat as f,
	HASH_GLSL,
	SIMPLEX_NOISE_GLSL,
} from '../webgl/glsl-chunks';
import {
	BEACON,
	BLEND,
	HALO,
	PLANET,
	SHADING,
	SITES,
} from './globe-horizon-config';

export const globeHorizonUniformNames = ['u_rotation', 'u_radius'] as const;

const DEGREES_PER_RADIAN = 180 / Math.PI;

export const globeHorizonFragmentShader = /* glsl */ `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_rotation;
uniform float u_radius;
uniform sampler2D u_land;

${HASH_GLSL}
${SIMPLEX_NOISE_GLSL}
${DITHER_TONE_GLSL}

const float PI = 3.141592653589793;

void main() {
	vec2 pixel = floor(gl_FragCoord.xy);
	vec2 uv = (pixel + 0.5) / u_resolution;
	float threshold = ditherThreshold(pixel);
	vec2 surface = (pixel + 0.5 - vec2(u_resolution.x * 0.5, 0.0)) / u_radius;
	float distanceFromCenter = length(surface);
	vec3 color = TONE_INK;

	if (distanceFromCenter < 1.0) {
		vec3 view = vec3(surface, sqrt(1.0 - distanceFromCenter * distanceFromCenter));
		float tiltCos = cos(${f(PLANET.tilt)});
		float tiltSin = sin(${f(PLANET.tilt)});
		vec3 tilted = vec3(view.x, view.y * tiltCos + view.z * tiltSin, view.z * tiltCos - view.y * tiltSin);
		float spinCos = cos(u_rotation);
		float spinSin = sin(u_rotation);
		vec3 world = vec3(tilted.x * spinCos - tilted.z * spinSin, tilted.y, tilted.x * spinSin + tilted.z * spinCos);
		float latitude = asin(clamp(world.y, -1.0, 1.0));
		float longitude = atan(world.z, -world.x) - PI;
		vec2 landUv = vec2(fract(longitude / (2.0 * PI) + 0.5), 0.5 - latitude / PI);
		bool land = texture2D(u_land, landUv).r > ${f(SHADING.coastline)};

		vec3 light = normalize(vec3(${f(SHADING.lightX)}, ${f(SHADING.lightY)}, ${f(SHADING.lightZ)}));
		float diffuse = max(dot(view, light), 0.0);
		float daylight = smoothstep(0.0, ${f(SHADING.terminatorWidth)}, diffuse + ${f(SHADING.terminatorOffset)});
		float rim = smoothstep(${f(SHADING.rimStart)}, 1.0, distanceFromCenter);

		float level = land
			? mix(${f(SHADING.landNight)}, ${f(SHADING.land)} + diffuse * ${f(SHADING.landLight)}, daylight)
			: mix(${f(SHADING.oceanNight)}, ${f(SHADING.ocean)} + diffuse * ${f(SHADING.oceanLight)}, daylight);
		level += rim * ${f(DITHER_STYLE.edgeLift)};
		float surface = surfaceThreshold(vec2(longitude * cos(latitude), latitude), u_radius);
		color = dithered(level, surface);

		vec2 degrees = vec2(longitude, latitude) * ${f(DEGREES_PER_RADIAN)};
		vec2 siteCell = floor(degrees / ${f(SITES.gridDegrees)});
		vec2 siteCenter = (siteCell + 0.25 + 0.5 * vec2(hash(siteCell), hash(siteCell + 7.3))) * ${f(SITES.gridDegrees)};
		vec2 toSite = (degrees - siteCenter) * vec2(cos(latitude), 1.0);
		if (land && hash(siteCell + 3.1) > ${f(SITES.chance)} && length(toSite) < ${f(SITES.radiusDegrees)}) {
			color = signalDithered(${f(SITES.level)} * daylight + ${f(SHADING.landNight)} * (1.0 - daylight), surface);
		}

		float beaconLatitude = ${f(BEACON.latitude)} / ${f(DEGREES_PER_RADIAN)};
		float beaconLongitude = ${f(BEACON.longitude)} / ${f(DEGREES_PER_RADIAN)};
		vec3 beacon = vec3(cos(beaconLatitude) * cos(beaconLongitude), sin(beaconLatitude), -sin(beaconLongitude) * cos(beaconLatitude));
		float beaconDegrees = acos(clamp(dot(world, beacon), -1.0, 1.0)) * ${f(DEGREES_PER_RADIAN)};
		float ringPhase = fract(u_time / ${f(BEACON.ringSeconds)});
		float ringRadius = ringPhase * ${f(BEACON.ringReachDegrees)};
		float ring = (1.0 - smoothstep(0.0, ${f(BEACON.ringWidthDegrees)}, abs(beaconDegrees - ringRadius))) *
			(1.0 - ringPhase) * ${f(BEACON.ringStrength)};
		if (beaconDegrees < ${f(BEACON.radiusDegrees)}) color = SIGNAL_PAPER;
		if (covers(ring, surface)) color = SIGNAL_LIGHT;
	} else {
		float halo = exp(-(distanceFromCenter - 1.0) * ${f(HALO.falloff)}) * ${f(HALO.strength)};
		halo *= smoothstep(0.0, ${f(HALO.topFade)}, 1.0 - uv.y);
		color = dithered(halo, organicThreshold(pixel));
	}

	float ragged = snoise(uv * vec2(u_resolution.x / u_resolution.y, 1.0) * ${f(BLEND.noiseScale)}) * ${f(BLEND.noiseAmount)};
	float sideFade = distanceFromCenter < 1.0 ? ${f(BLEND.planetSideFade)} : ${f(BLEND.sideFade)};
	float sides = smoothstep(0.0, sideFade, min(uv.x, 1.0 - uv.x) + ragged);
	if (!covers(sides, organicThreshold(pixel))) color = TONE_INK;

	gl_FragColor = vec4(powerOn(color, threshold), 1.0);
}
`;
