/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glslFloat } from '@/components/landing/visuals/webgl/glsl-chunks';
import { FIELD } from './hosts-config';

const DEPTH = `exp(-max(-v_world.z - 1.0, 0.0) * ${glslFloat(FIELD.depthFalloff)})`;

export const MACHINE_VERTEX_SHADER = /* glsl */ `
attribute float a_fill;
attribute float a_seed;
varying vec3 v_normal;
varying vec3 v_world;
varying vec3 v_local;
varying float v_fill;
varying float v_seed;

void main() {
	v_fill = a_fill;
	v_seed = a_seed;
	v_local = position;
	vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
	v_normal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
	v_world = world.xyz;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const MACHINE_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 u_key;
uniform float u_time;
uniform vec3 u_half;
varying vec3 v_normal;
varying vec3 v_world;
varying vec3 v_local;
varying float v_fill;
varying float v_seed;

void main() {
	float lambert = max(dot(normalize(v_normal), normalize(u_key)), 0.0);
	float depth = ${DEPTH};
	float top = step(u_half.y * 0.96, v_local.y);
	vec2 face = abs(v_local.xz) / u_half.xz;
	float panel = top * step(max(face.x, face.y), 0.62);
	float rim = top * (1.0 - panel);
	float vent = (1.0 - top) * step(0.5, fract(v_local.x * 9.0)) * step(abs(v_local.y), u_half.y * 0.45) * 0.05;
	float structure = (0.07 + lambert * 0.3 + rim * 0.05 + vent) * depth;
	float flicker = 0.85 + 0.15 * sin(u_time * (1.1 + v_seed) + v_seed * 30.0);
	float light = panel * v_fill * (0.5 + 0.22 * flicker) * (0.55 + 0.45 * depth);
	float idle = panel * (1.0 - v_fill) * 0.04 * depth;
	gl_FragColor = vec4(light, structure + idle, light > 0.02 ? 1.0 : 0.0, 1.0);
}
`;

export const FLOOR_VERTEX_SHADER = /* glsl */ `
varying vec3 v_world;

void main() {
	vec4 world = modelMatrix * vec4(position, 1.0);
	v_world = world.xyz;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FLOOR_FRAGMENT_SHADER = /* glsl */ `
varying vec3 v_world;

void main() {
	float depth = ${DEPTH};
	vec2 cell = abs(fract(v_world.xz / ${glslFloat(FIELD.pitch)}) - 0.5);
	float seam = 1.0 - smoothstep(0.0, 0.03, min(cell.x, cell.y));
	gl_FragColor = vec4(0.0, (0.035 + seam * 0.05) * depth, 0.0, 1.0);
}
`;

export const BEAD_FRAGMENT_SHADER = /* glsl */ `
uniform float u_light;
varying vec3 v_normal;

void main() {
	float facing = clamp(abs(normalize(v_normal).z), 0.0, 1.0);
	gl_FragColor = vec4(u_light * (0.7 + 0.6 * facing), 0.0, 1.0, 1.0);
}
`;
