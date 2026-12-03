/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	HalfFloatType,
	IcosahedronGeometry,
	InstancedMesh,
	LinearFilter,
	MathUtils,
	Matrix4,
	Mesh,
	OrthographicCamera,
	PerspectiveCamera,
	PlaneGeometry,
	Quaternion,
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
import { createCoinGeometry, createMarkTexture } from './coin-geometry';
import {
	BACKDROP_FRAGMENT_SHADER,
	COIN_FRAGMENT_SHADER,
	COIN_VERTEX_SHADER,
	DUST_FRAGMENT_SHADER,
	ENVIRONMENT_VERTEX_SHADER,
	POST_FRAGMENT_SHADER,
	POST_VERTEX_SHADER,
} from './coin-shaders';
import {
	BACKDROP,
	CAMERA,
	COIN,
	DUST,
	RENDER,
	STREAM,
	STREAM_TONES,
	WAVE,
} from './usdc-config';

const MISSING_TONE = [0, 0, 0] as const;
const GOLDEN_RATIO = 0.6180339;
const PLASTIC_RATIO = 0.7548776;
const SILVER_SEED = 0.5698403;

type Line = {
	start: Vector2;
	direction: Vector2;
	normal: Vector2;
	radius: number;
	count: number;
	length: number;
};

type CoinMesh = Mesh<ReturnType<typeof createCoinGeometry>, ShaderMaterial>;

function readTones(tokens: readonly string[]) {
	return tokens.map(
		(token) => new Vector3(...(readCssColor(token) ?? MISSING_TONE))
	);
}

function smootherstep(value: number) {
	const t = MathUtils.clamp(value, 0, 1);
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function waveTurn(seconds: number, along: number) {
	const phase = seconds / WAVE.periodSeconds - along * WAVE.span;
	const passed = Math.floor(phase);
	return (passed + smootherstep((phase - passed) / WAVE.flipShare)) * Math.PI;
}

function createPost(sceneTarget: WebGLRenderTarget) {
	const material = new ShaderMaterial({
		vertexShader: POST_VERTEX_SHADER,
		fragmentShader: POST_FRAGMENT_SHADER,
		depthTest: false,
		depthWrite: false,
		uniforms: {
			u_scene: { value: sceneTarget.texture },
			u_cells: { value: new Vector2(1, 1) },
			u_light: { value: readTones(DITHER_TONE_TOKENS) },
			u_structure: { value: readTones(STREAM_TONES) },
			u_glow: { value: RENDER.glow },
			u_glowRadius: { value: RENDER.glowRadius },
			u_fade: { value: new Vector4(...RENDER.fade) },
		},
	});
	const scene = new Scene();
	scene.add(new Mesh(new PlaneGeometry(2, 2), material));
	return {
		scene,
		material,
		camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1),
	};
}

function createBackdrop() {
	const material = new ShaderMaterial({
		vertexShader: ENVIRONMENT_VERTEX_SHADER,
		fragmentShader: BACKDROP_FRAGMENT_SHADER,
		uniforms: {
			u_time: { value: 0 },
			u_lineMiddle: { value: new Vector2() },
			u_lineDirection: { value: new Vector2() },
			u_lineNormal: { value: new Vector2() },
			u_spread: { value: 1 },
			u_halfLength: { value: 1 },
		},
	});
	const mesh = new Mesh(new PlaneGeometry(1, 1), material);
	mesh.position.z = BACKDROP.depth;
	return mesh;
}

function createDust() {
	const mesh = new InstancedMesh(
		new IcosahedronGeometry(DUST.size, 0),
		new ShaderMaterial({
			vertexShader: ENVIRONMENT_VERTEX_SHADER,
			fragmentShader: DUST_FRAGMENT_SHADER,
			uniforms: {
				u_level: { value: DUST.level },
				u_diffuse: { value: DUST.diffuse },
				u_key: { value: new Vector3(...COIN.key) },
			},
		}),
		DUST.count
	);
	const seeds = Array.from({ length: DUST.count }, (_, index) => ({
		along: (index * GOLDEN_RATIO) % 1,
		across: ((index * PLASTIC_RATIO) % 1) * 2 - 1,
		depth: DUST.nearest - ((index * SILVER_SEED) % 1) * DUST.depthRange,
	}));
	return { mesh, seeds };
}

export function createCoinStream(canvas: HTMLCanvasElement) {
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

	const sceneTarget = new WebGLRenderTarget(1, 1, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
	});
	const post = createPost(sceneTarget);
	const scene = new Scene();
	const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
	camera.position.set(0, 0, CAMERA.distance);

	const backdrop = createBackdrop();
	scene.add(backdrop);
	const dust = createDust();
	scene.add(dust.mesh);

	const geometry = createCoinGeometry();
	const mark = createMarkTexture(getComputedStyle(canvas).fontFamily);
	let coins: CoinMesh[] = [];
	let line: Line | null = null;

	const createCoin = () => {
		const material = new ShaderMaterial({
			vertexShader: COIN_VERTEX_SHADER,
			fragmentShader: COIN_FRAGMENT_SHADER,
			uniforms: {
				u_mark: { value: mark },
				u_markDepth: { value: COIN.markDepth },
				u_dim: { value: 1 },
				u_faceLow: { value: COIN.faceLow },
				u_faceHigh: { value: COIN.faceHigh },
				u_key: { value: new Vector3(...COIN.key) },
				u_strip: { value: new Vector3(...COIN.strip) },
			},
		});
		const mesh: CoinMesh = new Mesh(geometry, material);
		scene.add(mesh);
		return mesh;
	};

	function layoutLine(aspect: number) {
		const halfHeight =
			CAMERA.distance * Math.tan(MathUtils.degToRad(CAMERA.fov / 2));
		const halfWidth = halfHeight * aspect;
		const fit = aspect > STREAM.wideAbove ? STREAM.wide : STREAM.narrow;
		const start = new Vector2(
			fit.start[0] * halfWidth,
			fit.start[1] * halfHeight
		);
		const end = new Vector2(fit.end[0] * halfWidth, fit.end[1] * halfHeight);
		const radius = fit.radius * Math.min(halfWidth, halfHeight) * 2;
		const length = start.distanceTo(end);
		const direction = end.clone().sub(start).normalize();
		const count = Math.max(
			STREAM.minimumCoins,
			Math.round(length / (radius * STREAM.spacing))
		);
		return {
			halfWidth,
			halfHeight,
			line: {
				start,
				direction,
				normal: new Vector2(-direction.y, direction.x),
				radius,
				count,
				length,
			},
		};
	}

	function fitBackdrop(next: Line, halfWidth: number, halfHeight: number) {
		const scale = (CAMERA.distance - BACKDROP.depth) / CAMERA.distance;
		backdrop.scale.set(
			halfWidth * 2 * scale * BACKDROP.overscan,
			halfHeight * 2 * scale * BACKDROP.overscan,
			1
		);
		const uniforms = backdrop.material.uniforms;
		uniforms.u_lineMiddle.value
			.copy(next.start)
			.addScaledVector(next.direction, next.length / 2)
			.multiplyScalar(scale);
		uniforms.u_lineDirection.value.copy(next.direction);
		uniforms.u_lineNormal.value.copy(next.normal);
		uniforms.u_spread.value = next.radius * scale;
		uniforms.u_halfLength.value = (next.length / 2) * scale;
	}

	function resize(columns: number, rows: number) {
		const aspect = columns / rows;
		renderer.setSize(columns, rows, false);
		sceneTarget.setSize(
			columns * RENDER.supersample,
			rows * RENDER.supersample
		);
		post.material.uniforms.u_cells.value.set(columns, rows);
		camera.aspect = aspect;
		camera.updateProjectionMatrix();
		const fitted = layoutLine(aspect);
		line = fitted.line;
		fitBackdrop(line, fitted.halfWidth, fitted.halfHeight);
		while (coins.length < line.count) coins.push(createCoin());
		for (const coin of coins.slice(line.count)) {
			scene.remove(coin);
			coin.material.dispose();
		}
		coins = coins.slice(0, line.count);
		for (const coin of coins) coin.scale.setScalar(line.radius);
	}

	const forward = new Vector3(0, 0, 1);
	const up = new Vector3(0, 1, 0);
	const axis = new Vector3();
	const along3 = new Vector3();
	const across3 = new Vector3();
	const spin = new Quaternion();
	const matrix = new Matrix4();

	function placeCoins(current: Line, seconds: number, flow: number) {
		const { start, direction, normal, radius, count, length } = current;
		along3.set(direction.x, direction.y, 0);
		across3.set(normal.x, normal.y, 0);
		coins.forEach((coin, index) => {
			const along = (index / count + flow) % 1;
			const distance = along * (length + radius * 2) - radius;
			const sway =
				Math.sin(seconds * STREAM.swaySpeed + index * 1.9) *
				radius *
				STREAM.sway;
			coin.position.set(
				start.x + direction.x * distance + normal.x * sway,
				start.y + direction.y * distance + normal.y * sway,
				(index % 2 ? 1 : -1) * radius * STREAM.depth
			);
			const turn = along * STREAM.twist + waveTurn(seconds, along);
			const rock =
				Math.sin(seconds * STREAM.rockSpeed + index * 1.3) * STREAM.rock;
			axis
				.copy(forward)
				.multiplyScalar(Math.cos(turn))
				.addScaledVector(along3, Math.sin(turn))
				.addScaledVector(across3, rock)
				.normalize();
			coin.quaternion.setFromUnitVectors(up, axis);
			spin.setFromAxisAngle(up, seconds * STREAM.spinSpeed + index * 0.7);
			coin.quaternion.multiply(spin);
			coin.material.uniforms.u_dim.value =
				STREAM.dimBase + coin.position.z / (radius * STREAM.dimDepth);
		});
	}

	function placeDust(current: Line, flow: number) {
		const { start, direction, normal, radius, length } = current;
		dust.seeds.forEach((seed, index) => {
			const along = (seed.along + flow * DUST.drift) % 1;
			const distance = along * (length + DUST.overshoot * 2) - DUST.overshoot;
			const offset = seed.across * radius * DUST.reach;
			matrix.makeTranslation(
				start.x + direction.x * distance + normal.x * offset,
				start.y + direction.y * distance + normal.y * offset,
				seed.depth
			);
			dust.mesh.setMatrixAt(index, matrix);
		});
		dust.mesh.instanceMatrix.needsUpdate = true;
	}

	function render(seconds: number) {
		if (!line) return;
		const flow = seconds / STREAM.loopSeconds;
		placeCoins(line, seconds, flow);
		placeDust(line, flow);
		backdrop.material.uniforms.u_time.value = seconds;
		renderer.setRenderTarget(sceneTarget);
		renderer.setClearColor(0x000000, 0);
		renderer.clear();
		renderer.render(scene, camera);
		renderer.setRenderTarget(null);
		renderer.clear();
		renderer.render(post.scene, post.camera);
	}

	return { resize, render };
}

export type CoinStream = NonNullable<ReturnType<typeof createCoinStream>>;
