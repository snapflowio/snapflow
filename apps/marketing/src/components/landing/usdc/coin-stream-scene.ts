/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	IcosahedronGeometry,
	InstancedMesh,
	MathUtils,
	Matrix4,
	Mesh,
	PerspectiveCamera,
	PlaneGeometry,
	Quaternion,
	Scene,
	ShaderMaterial,
	Vector2,
	Vector3,
	Vector4,
} from 'three';
import {
	createDitherStage,
	type DitherStage,
	DUST_FRAGMENT_SHADER,
	ENVIRONMENT_VERTEX_SHADER,
} from '@/components/landing/visuals/webgl/dither-stage';
import { playScene } from '@/components/landing/visuals/webgl/scene-player';
import { createCoinGeometry, createMarkTexture } from './coin-geometry';
import {
	COIN_FRAGMENT_SHADER,
	COIN_VERTEX_SHADER,
	FLOOR_FRAGMENT_SHADER,
	FLOOR_VERTEX_SHADER,
} from './coin-shaders';
import {
	BACKDROP,
	CAMERA,
	COIN,
	DUST,
	FLOOR,
	RENDER,
	SPILL,
	STILL_SECONDS,
	STREAM,
	STREAM_FRAME_RATE,
	STREAM_TONES,
	WAVE,
} from './usdc-config';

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

function smootherstep(value: number) {
	const t = MathUtils.clamp(value, 0, 1);
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function waveTurn(seconds: number, along: number) {
	const phase = seconds / WAVE.periodSeconds - along * WAVE.span;
	const passed = Math.floor(phase);
	return (passed + smootherstep((phase - passed) / WAVE.flipShare)) * Math.PI;
}

type FloorUniforms = ReturnType<typeof createFloorUniforms>;

function createFloorUniforms() {
	return {
		u_floorAspect: { value: 1 },
		u_floorTime: { value: 0 },
		u_floorCopyFade: { value: 0 },
	};
}

function createBackdrop(floor: FloorUniforms) {
	const material = new ShaderMaterial({
		vertexShader: FLOOR_VERTEX_SHADER,
		fragmentShader: FLOOR_FRAGMENT_SHADER,
		uniforms: {
			...floor,
			u_spill: {
				value: Array.from({ length: SPILL.maxCoins }, () => new Vector4()),
			},
			u_spillCount: { value: 0 },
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

function createCoinStream(canvas: HTMLCanvasElement) {
	const created = createDitherStage(canvas, {
		supersample: RENDER.supersample,
		glow: RENDER.glow,
		glowRadius: RENDER.glowRadius,
		fade: RENDER.fade,
		structureTones: STREAM_TONES,
	});
	if (!created) return null;
	const stage: DitherStage = created;
	const scene = new Scene();
	const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
	camera.position.set(0, 0, CAMERA.distance);

	const floor = createFloorUniforms();
	const ndcPerUnit = { value: new Vector2(1, 1) };
	const backdrop = createBackdrop(floor);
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
				u_ndcPerUnit: ndcPerUnit,
				...floor,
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

	function fitBackdrop(halfWidth: number, halfHeight: number) {
		const scale = (CAMERA.distance - BACKDROP.depth) / CAMERA.distance;
		const top = FLOOR.horizon + FLOOR.horizonSoft;
		const bottom = -BACKDROP.overscan;
		backdrop.scale.set(
			halfWidth * 2 * scale * BACKDROP.overscan,
			(top - bottom) * halfHeight * scale,
			1
		);
		backdrop.position.y = ((top + bottom) / 2) * halfHeight * scale;
		ndcPerUnit.value.set(1 / halfWidth, 1 / halfHeight);
	}

	function resize(columns: number, rows: number) {
		const aspect = columns / rows;
		stage.resize(columns, rows);
		camera.aspect = aspect;
		camera.updateProjectionMatrix();
		const fitted = layoutLine(aspect);
		line = fitted.line;
		fitBackdrop(fitted.halfWidth, fitted.halfHeight);
		floor.u_floorAspect.value = aspect;
		floor.u_floorCopyFade.value = aspect > STREAM.wideAbove ? 1 : 0;
		while (coins.length < line.count) coins.push(createCoin());
		for (const coin of coins.slice(line.count)) {
			scene.remove(coin);
			coin.material.dispose();
		}
		coins = coins.slice(0, line.count);
		for (const spill of backdrop.material.uniforms.u_spill.value) {
			spill.set(0, 0, 1, 0);
		}
		backdrop.material.uniforms.u_spillCount.value = Math.min(
			line.count,
			SPILL.maxCoins
		);
		for (const coin of coins) coin.scale.setScalar(line.radius);
	}

	const forward = new Vector3(0, 0, 1);
	const up = new Vector3(0, 1, 0);
	const axis = new Vector3();
	const along3 = new Vector3();
	const across3 = new Vector3();
	const spin = new Quaternion();
	const matrix = new Matrix4();
	const projected = new Vector3();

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
			placeSpill(index, coin, Math.abs(axis.z));
		});
	}

	function placeSpill(index: number, coin: CoinMesh, facing: number) {
		const spill = backdrop.material.uniforms.u_spill.value[index];
		if (!(spill && line)) return;
		projected.copy(coin.position).project(camera);
		const reach = line.radius * ndcPerUnit.value.x * SPILL.reach;
		const strength = MathUtils.smoothstep(facing, SPILL.minimumFacing, 1);
		spill.set(
			projected.x,
			projected.y - line.radius * ndcPerUnit.value.y * SPILL.drop * 2,
			reach,
			strength
		);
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
		floor.u_floorTime.value = seconds;
		stage.render(scene, camera);
	}

	return { resize, render };
}

export function createUsdcPlayer(root: HTMLElement) {
	return playScene(root, createCoinStream, {
		frameRate: STREAM_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}
