/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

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

export const GLASS_CORE_FRAGMENT_SHADER = /* glsl */ `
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
