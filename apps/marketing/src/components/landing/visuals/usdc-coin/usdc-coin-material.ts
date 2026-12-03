/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Color, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import {
	DITHER_PALETTE,
	DITHER_STYLE,
	type DitherPaletteUniform,
	TONE,
} from '@/components/landing/visuals/dither-style';
import { DITHER_TONE_GLSL } from '@/components/landing/visuals/webgl/glsl-chunks';
import { GLINT_SWEEP, LIGHTING } from './usdc-coin-config';

const GLSL_DECIMALS = 4;
const RAMP_STEPS = TONE.paper;

function glslFloat(value: number) {
	const fixed = value.toFixed(GLSL_DECIMALS);
	return fixed.includes('.') ? fixed : `${fixed}.0`;
}

function glslVec3([x, y, z]: readonly [number, number, number]) {
	return `vec3(${glslFloat(x)}, ${glslFloat(y)}, ${glslFloat(z)})`;
}

const vertexShader = `
	varying vec3 v_viewNormal;
	varying vec2 v_viewPosition;

	void main() {
		vec4 localPosition = vec4(position, 1.0);
		vec3 localNormal = normal;
		#ifdef USE_INSTANCING
			localPosition = instanceMatrix * localPosition;
			localNormal = mat3(instanceMatrix) * localNormal;
		#endif
		vec4 viewPosition = modelViewMatrix * localPosition;
		v_viewNormal = normalize(normalMatrix * localNormal);
		v_viewPosition = viewPosition.xy;
		gl_Position = projectionMatrix * viewPosition;
	}
`;

const fragmentShader = `
	uniform float u_time;
	uniform float u_densityOffset;
	uniform float u_sweepAmount;
	uniform bool u_sparkle;
	varying vec3 v_viewNormal;
	varying vec2 v_viewPosition;

	${DITHER_TONE_GLSL}

	float hash(vec2 position) {
		return fract(sin(dot(position, vec2(12.9898, 78.233))) * 43758.5453);
	}

	void main() {
		vec3 normal = normalize(v_viewNormal);
		float key = max(dot(normal, normalize(${glslVec3(LIGHTING.keyDirection)})), 0.0);
		float fill = max(dot(normal, normalize(${glslVec3(LIGHTING.fillDirection)})), 0.0);
		float rim = pow(1.0 - abs(normal.z), ${glslFloat(LIGHTING.rimPower)});

		vec2 pixel = floor(gl_FragCoord.xy);
		float threshold = ditherThreshold(pixel);

		float falloff = (v_viewPosition.y - v_viewPosition.x * ${glslFloat(LIGHTING.falloffAcross)}) * ${glslFloat(LIGHTING.falloff)};
		float light = clamp(
			${glslFloat(LIGHTING.ambient)} + key * ${glslFloat(LIGHTING.key)} + fill * ${glslFloat(LIGHTING.fill)} + falloff + u_densityOffset,
			0.0,
			1.0
		);
		float scaled = clamp(light * ${glslFloat(RAMP_STEPS)} + rim * ${glslFloat(DITHER_STYLE.edgeLift)}, 0.0, ${glslFloat(RAMP_STEPS)});
		float level = floor(scaled);
		float blend = clamp((fract(scaled) - 0.5) / ${glslFloat(LIGHTING.bandWidth)} + 0.5, 0.0, 1.0);
		vec3 color = threshold < blend ? signalColor(level + 1.0) : signalColor(level);

		float sweepAt = mod(u_time * ${glslFloat(GLINT_SWEEP.speed)}, ${glslFloat(GLINT_SWEEP.period)}) - ${glslFloat(GLINT_SWEEP.offset)};
		float sweep = 1.0 - smoothstep(0.0, ${glslFloat(GLINT_SWEEP.width)}, abs(v_viewPosition.x + v_viewPosition.y * ${glslFloat(GLINT_SWEEP.slant)} - sweepAt));
		if (threshold < sweep * light * u_sweepAmount) color = SIGNAL_PAPER;

		float glint = hash(pixel + floor(u_time * ${glslFloat(LIGHTING.glintRate)}));
		if (u_sparkle && key > ${glslFloat(LIGHTING.glintMinimumKey)} && glint > ${glslFloat(LIGHTING.glintThreshold)}) color = SIGNAL_PAPER;

		if (!poweredOn(color, threshold)) discard;
		gl_FragColor = vec4(color, 1.0);
	}
`;

function readToken(styles: CSSStyleDeclaration, token: string) {
	const value = styles.getPropertyValue(token).trim();
	if (!value) {
		throw new Error(`The dithered mesh needs ${token} in global.css`);
	}
	const color = new Color().setStyle(value);
	const srgb = new Color();
	color.getRGB(srgb, SRGBColorSpace);
	return new Vector3(srgb.r, srgb.g, srgb.b);
}

export function readDitherPalette() {
	const styles = getComputedStyle(document.documentElement);
	return new Map<DitherPaletteUniform, Vector3>(
		DITHER_PALETTE.map(([uniform, token]) => [
			uniform,
			readToken(styles, token),
		])
	);
}

export type DitherPalette = ReturnType<typeof readDitherPalette>;

export type DitherFinish = {
	densityOffset: number;
	glint: boolean;
	sparkle?: boolean;
};

export function createCoinMaterial(
	{ densityOffset, glint, sparkle = true }: DitherFinish,
	palette: DitherPalette
) {
	return new ShaderMaterial({
		fragmentShader,
		vertexShader,
		uniforms: {
			u_time: { value: 0 },
			u_reveal: { value: 0 },
			u_densityOffset: { value: densityOffset },
			u_sweepAmount: { value: glint ? GLINT_SWEEP.amount : 0 },
			u_sparkle: { value: sparkle },
			...Object.fromEntries(
				[...palette].map(([uniform, value]) => [uniform, { value }])
			),
		},
	});
}
