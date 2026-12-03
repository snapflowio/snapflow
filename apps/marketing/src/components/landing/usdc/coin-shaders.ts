/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DITHER_TONE_TOKENS } from '@/components/landing/visuals/dither-style';
import {
	BAYER_GLSL,
	glslFloat,
} from '@/components/landing/visuals/webgl/glsl-chunks';
import { BACKDROP, COIN } from './usdc-config';

const TONE_COUNT = DITHER_TONE_TOKENS.length;
const LEVELS = glslFloat(TONE_COUNT - 1);
const MARK_SPAN = glslFloat(COIN.ring[0] * 1.5);
const MARK_RADIUS = glslFloat(COIN.ring[0] * 0.76);
const MARK_STEP = glslFloat(2 / COIN.markSize);

export const COIN_VERTEX_SHADER = /* glsl */ `
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_localNormal;
varying vec3 v_tangentX;
varying vec3 v_tangentZ;

void main() {
	v_local = position;
	v_localNormal = normal;
	v_normal = normalize(normalMatrix * normal);
	v_tangentX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
	v_tangentZ = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
	vec4 view = modelViewMatrix * vec4(position, 1.0);
	v_position = view.xyz;
	gl_Position = projectionMatrix * view;
}
`;

export const COIN_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D u_mark;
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

	float face = body + innerRim;
	float rim = 0.6 + 0.18 * soft + 0.12 * sin(atan(v_local.z, v_local.x) * 3.0 + soft * 4.0);
	float bevel = 0.8 + 0.25 * soft;
	float base = face * faceness + rim * sideness + bevel * bevelness;
	float light = base + fresnel * 0.3 + key * 0.45 + strip * 0.5;
	gl_FragColor = vec4(light * u_dim, 0.0, 1.0, 1.0);
}
`;

export const ENVIRONMENT_VERTEX_SHADER = /* glsl */ `
varying vec3 v_normal;
varying vec3 v_world;

void main() {
	mat4 model = modelMatrix;
	#ifdef USE_INSTANCING
		model = modelMatrix * instanceMatrix;
	#endif
	vec4 world = model * vec4(position, 1.0);
	v_world = world.xyz;
	v_normal = normalize(mat3(viewMatrix) * mat3(model) * normal);
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const DUST_FRAGMENT_SHADER = /* glsl */ `
uniform float u_level;
uniform float u_diffuse;
uniform vec3 u_key;
varying vec3 v_normal;

void main() {
	float lambert = max(dot(normalize(v_normal), normalize(u_key)), 0.0);
	gl_FragColor = vec4(0.0, u_level + lambert * u_diffuse, 0.0, 1.0);
}
`;

export const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
uniform float u_time;
uniform vec2 u_lineMiddle;
uniform vec2 u_lineDirection;
uniform vec2 u_lineNormal;
uniform float u_spread;
uniform float u_halfLength;
varying vec3 v_world;

void main() {
	vec2 point = v_world.xy - u_lineMiddle;
	float across = abs(dot(point, u_lineNormal));
	float along = dot(point, u_lineDirection);
	float beam = exp(-pow(across / (u_spread * ${glslFloat(BACKDROP.spread)}), 2.0)) * ${glslFloat(BACKDROP.beam)};
	float bands = 0.5 + 0.5 * sin(along * ${glslFloat(BACKDROP.bandFrequency)} - u_time * ${glslFloat(BACKDROP.bandSpeed)});
	float value = beam * (0.8 + 0.2 * bands) * smoothstep(1.2, 0.15, abs(along) / u_halfLength);
	gl_FragColor = vec4(0.0, value, 0.0, 1.0);
}
`;

export const POST_VERTEX_SHADER = /* glsl */ `
void main() {
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const POST_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D u_scene;
uniform vec2 u_cells;
uniform vec3 u_light[${TONE_COUNT}];
uniform vec3 u_structure[${TONE_COUNT}];
uniform float u_glow;
uniform float u_glowRadius;
uniform vec4 u_fade;

${BAYER_GLSL}

float quantise(float value, float threshold) {
	float scaled = clamp(value, 0.0, 1.0) * ${LEVELS};
	float base = floor(scaled);
	return min(${LEVELS}, base + (scaled - base > threshold ? 1.0 : 0.0));
}

void main() {
	vec2 cell = floor(gl_FragCoord.xy);
	vec2 uv = (cell + 0.5) / u_cells;
	vec4 scene = texture2D(u_scene, uv);

	vec2 reach = u_glowRadius / u_cells;
	float glow = 0.0;
	for (int ring = 1; ring <= 3; ring++) {
		float ringScale = float(ring);
		for (int tap = 0; tap < 10; tap++) {
			float angle = float(tap) * 0.6283 + ringScale * 0.9;
			glow += texture2D(u_scene, uv + vec2(cos(angle), sin(angle)) * reach * ringScale).r / ringScale;
		}
	}
	glow *= u_glow / 18.3;

	float fade =
		smoothstep(0.0, u_fade.x, uv.x) *
		smoothstep(0.0, u_fade.y, 1.0 - uv.x) *
		smoothstep(0.0, u_fade.z, 1.0 - uv.y) *
		smoothstep(0.0, u_fade.w, uv.y);

	float subject = max(scene.r, glow * (1.0 - scene.b)) * fade;
	float environment = scene.g * fade;
	float threshold = ditherThreshold(vec2(cell.x, u_cells.y - 1.0 - cell.y));
	int lightLevel = int(quantise(subject, threshold));
	int structureLevel = int(quantise(environment, threshold));
	gl_FragColor = vec4(lightLevel > 0 ? u_light[lightLevel] : u_structure[structureLevel], 1.0);
}
`;
