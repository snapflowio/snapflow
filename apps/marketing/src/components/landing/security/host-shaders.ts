/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glslFloat } from '@/components/landing/visuals/webgl/glsl-chunks';
import { SHELL } from './security-config';

export const SOLID_VERTEX_SHADER = /* glsl */ `
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_world;
varying vec3 v_center;

void main() {
	v_local = position;
	v_center = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	v_normal = normalize(normalMatrix * normal);
	vec4 world = modelMatrix * vec4(position, 1.0);
	v_world = world.xyz;
	vec4 view = viewMatrix * world;
	v_position = view.xyz;
	gl_Position = projectionMatrix * view;
}
`;

export const SHELL_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 u_key;
uniform vec3 u_half;
uniform vec3 u_hit;
uniform float u_hitAge;
uniform float u_hitGain;
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_world;

void main() {
	vec3 normal = normalize(v_normal);
	vec3 view = normalize(-v_position);
	float facing = dot(normal, view);
	float back = facing < 0.0 ? ${glslFloat(SHELL.back)} : 1.0;
	normal = facing < 0.0 ? -normal : normal;
	float fresnel = pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 2.4);
	float keyAlign = max(dot(reflect(-view, normal), normalize(u_key)), 0.0);
	float key = pow(keyAlign, 36.0);
	float soft = pow(keyAlign, 5.0);

	vec3 reach = abs(v_local) / u_half;
	float second = reach.x + reach.y + reach.z - max(max(reach.x, reach.y), reach.z) - min(min(reach.x, reach.y), reach.z);
	float edge = smoothstep(0.82, 0.965, second);

	float structure = (${glslFloat(SHELL.ambient)} + fresnel * ${glslFloat(SHELL.fresnel)} + soft * ${glslFloat(SHELL.sheen)} + key * 0.6 + edge * ${glslFloat(SHELL.edge)}) * back;

	float distanceToHit = distance(v_world, u_hit);
	float ring = exp(-pow((distanceToHit - u_hitAge * ${glslFloat(SHELL.ringSpeed)}) / ${glslFloat(SHELL.ringWidth)}, 2.0));
	float spark = exp(-pow(distanceToHit / ${glslFloat(SHELL.coreRadius)}, 2.0)) * smoothstep(0.35, 0.0, u_hitAge);
	float light = (ring * 0.9 + spark * 1.4) * u_hitGain * smoothstep(1.1, 0.0, u_hitAge) * back;

	gl_FragColor = vec4(light, structure, 0.0, 1.0);
}
`;

export const GUEST_FRAGMENT_SHADER = /* glsl */ `
uniform float u_light;
uniform float u_low;
uniform float u_high;
uniform vec3 u_key;
uniform vec3 u_strip;
uniform float u_half;
varying vec3 v_normal;
varying vec3 v_position;
varying vec3 v_local;
varying vec3 v_center;

void main() {
	vec3 normal = normalize(v_normal);
	vec3 view = normalize(-v_position);
	float fresnel = pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 2.2);
	vec3 reflected = reflect(-view, normal);
	float keyAlign = max(dot(reflected, normalize(u_key)), 0.0);
	float key = pow(keyAlign, 30.0);
	float soft = pow(keyAlign, 4.0);
	float strip = smoothstep(0.14, 0.0, abs(dot(reflected, normalize(u_strip)))) * smoothstep(-0.2, 0.4, reflected.z);
	float split = smoothstep(-0.04, 0.04, dot(v_position.xy - v_center.xy, normalize(vec2(1.0, -0.55))));
	float body = mix(u_low, u_high, split) + 0.08 * (v_position.y - v_center.y);
	float edge = smoothstep(0.55, 0.9, max(max(abs(v_local.x), abs(v_local.y)), abs(v_local.z)) / u_half);
	float light = body + edge * 0.18 + fresnel * 0.35 + soft * 0.12 + key * 0.5 + strip * 0.45;
	gl_FragColor = vec4(light * u_light, 0.0, 1.0, 1.0);
}
`;

export const SURFACE_FRAGMENT_SHADER = /* glsl */ `
uniform float u_base;
uniform float u_diffuse;
uniform vec3 u_key;
uniform float u_grid;
uniform float u_gridStep;
uniform float u_gridAbove;
uniform float u_fadeRadius;
varying vec3 v_normal;
varying vec3 v_world;

void main() {
	float value = u_base + max(dot(normalize(v_normal), normalize(u_key)), 0.0) * u_diffuse;
	if (u_grid > 0.0 && v_world.y > u_gridAbove) {
		vec2 offset = abs(fract(v_world.xz / u_gridStep + 0.5) - 0.5) * u_gridStep;
		value += (1.0 - smoothstep(0.0, 0.035, min(offset.x, offset.y))) * u_grid;
	}
	if (u_fadeRadius > 0.0) value *= smoothstep(u_fadeRadius, u_fadeRadius * 0.35, length(v_world.xz));
	gl_FragColor = vec4(0.0, value, 0.0, 1.0);
}
`;

export const PROBE_FRAGMENT_SHADER = /* glsl */ `
uniform float u_light;
varying vec3 v_normal;
varying vec3 v_position;

void main() {
	float facing = clamp(dot(normalize(v_normal), normalize(-v_position)), 0.0, 1.0);
	gl_FragColor = vec4(u_light * (0.7 + 0.6 * facing), 0.0, 1.0, 1.0);
}
`;
