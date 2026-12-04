/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Camera,
	HalfFloatType,
	LinearFilter,
	Mesh,
	OrthographicCamera,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	Vector2,
	Vector3,
	Vector4,
	WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import { DITHER_TONE_TOKENS } from '@/components/landing/visuals/dither-style';
import { readCssColor } from '@/components/landing/visuals/webgl/fullscreen-program';
import {
	BAYER_GLSL,
	glslFloat,
} from '@/components/landing/visuals/webgl/glsl-chunks';

const TONE_COUNT = DITHER_TONE_TOKENS.length;
const LEVELS = glslFloat(TONE_COUNT - 1);
const MISSING_TONE = [0, 0, 0] as const;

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

const POST_VERTEX_SHADER = /* glsl */ `
void main() {
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_FRAGMENT_SHADER = /* glsl */ `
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

export type DitherStageOptions = {
	supersample: number;
	glow: number;
	glowRadius: number;
	fade: readonly [number, number, number, number];
	structureTones: readonly string[];
};

function reportShaderError(
	gl: WebGLRenderingContext,
	program: WebGLProgram,
	vertexShader: WebGLShader,
	fragmentShader: WebGLShader
) {
	if (gl.isContextLost()) return;
	const logs = [
		gl.getProgramInfoLog(program),
		gl.getShaderInfoLog(vertexShader),
		gl.getShaderInfoLog(fragmentShader),
	].filter(Boolean);
	reportError(new Error(`WebGL program link failed: ${logs.join('\n')}`));
}

function readTones(tokens: readonly string[]) {
	return tokens.map(
		(token) => new Vector3(...(readCssColor(token) ?? MISSING_TONE))
	);
}

export function createDitherStage(
	canvas: HTMLCanvasElement,
	options: DitherStageOptions
) {
	let renderer: WebGLRenderer;
	try {
		renderer = new WebGLRenderer({
			canvas,
			antialias: false,
			alpha: false,
			powerPreference: 'low-power',
		});
	} catch {
		return null;
	}
	renderer.setPixelRatio(1);
	renderer.autoClear = false;
	renderer.debug.onShaderError = reportShaderError;

	const sceneTarget = new WebGLRenderTarget(1, 1, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
	});
	const material = new ShaderMaterial({
		vertexShader: POST_VERTEX_SHADER,
		fragmentShader: POST_FRAGMENT_SHADER,
		depthTest: false,
		depthWrite: false,
		uniforms: {
			u_scene: { value: sceneTarget.texture },
			u_cells: { value: new Vector2(1, 1) },
			u_light: { value: readTones(DITHER_TONE_TOKENS) },
			u_structure: { value: readTones(options.structureTones) },
			u_glow: { value: options.glow },
			u_glowRadius: { value: options.glowRadius },
			u_fade: { value: new Vector4(...options.fade) },
		},
	});
	const postScene = new Scene();
	postScene.add(new Mesh(new PlaneGeometry(2, 2), material));
	const postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

	return {
		resize(columns: number, rows: number) {
			renderer.setSize(columns, rows, false);
			sceneTarget.setSize(
				columns * options.supersample,
				rows * options.supersample
			);
			material.uniforms.u_cells.value.set(columns, rows);
		},
		render(scene: Scene, camera: Camera) {
			renderer.setRenderTarget(sceneTarget);
			renderer.setClearColor(0x000000, 0);
			renderer.clear();
			renderer.render(scene, camera);
			renderer.setRenderTarget(null);
			renderer.clear();
			renderer.render(postScene, postCamera);
		},
	};
}

export type DitherStage = NonNullable<ReturnType<typeof createDitherStage>>;
