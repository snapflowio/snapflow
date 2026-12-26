/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AdditiveBlending,
	DoubleSide,
	Group,
	IcosahedronGeometry,
	InstancedMesh,
	MathUtils,
	Matrix4,
	Mesh,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
} from 'three';
import {
	createDitherStage,
	type DitherStage,
	DUST_FRAGMENT_SHADER,
	ENVIRONMENT_VERTEX_SHADER,
} from '@/components/landing/visuals/webgl/dither-stage';
import {
	GLASS_CORE_FRAGMENT_SHADER,
	SOLID_VERTEX_SHADER,
} from '@/components/landing/visuals/webgl/glass-shaders';
import { playScene } from '@/components/landing/visuals/webgl/scene-player';
import {
	cellCenters,
	createGuestGeometry,
	createPlinthGeometry,
	createShellGeometry,
	createSlabGeometry,
	hostSize,
} from './host-geometry';
import {
	PROBE_FRAGMENT_SHADER,
	SHELL_FRAGMENT_SHADER,
	SURFACE_FRAGMENT_SHADER,
} from './host-shaders';
import {
	CAMERA,
	DUST,
	FLOOR,
	GUEST,
	HOST,
	HOST_FRAME_RATE,
	HOST_TONES,
	KEY_LIGHT,
	PLINTH,
	PROBE,
	RENDER,
	SLAB,
	STILL_SECONDS,
} from './security-config';

const GOLDEN_RATIO = 0.6180339;
const PLASTIC_RATIO = 0.7548776;
const SILVER_SEED = 0.5698403;
const BRONZE_SEED = 0.381966;
const SHELL_RENDER_ORDER = 3;
const PROBE_SEGMENTS = [12, 8] as const;

type Cell = {
	shell: Mesh<ReturnType<typeof createShellGeometry>, ShaderMaterial>;
	guest: Mesh<ReturnType<typeof createGuestGeometry>, ShaderMaterial>;
	probe: Mesh<SphereGeometry, ShaderMaterial>;
	center: Vector3;
	seed: number;
};

type SurfaceOptions = {
	base: number;
	diffuse: number;
	grid?: number;
	gridStep?: number;
	gridAbove?: number;
	fadeRadius?: number;
};

function surfaceMaterial(options: SurfaceOptions) {
	return new ShaderMaterial({
		vertexShader: SOLID_VERTEX_SHADER,
		fragmentShader: SURFACE_FRAGMENT_SHADER,
		uniforms: {
			u_base: { value: options.base },
			u_diffuse: { value: options.diffuse },
			u_key: { value: new Vector3(...KEY_LIGHT) },
			u_grid: { value: options.grid ?? 0 },
			u_gridStep: { value: options.gridStep ?? 1 },
			u_gridAbove: { value: options.gridAbove ?? -FLOOR.size },
			u_fadeRadius: { value: options.fadeRadius ?? 0 },
		},
	});
}

function shellMaterial() {
	const half = HOST.cell / 2;
	return new ShaderMaterial({
		vertexShader: SOLID_VERTEX_SHADER,
		fragmentShader: SHELL_FRAGMENT_SHADER,
		transparent: true,
		depthWrite: false,
		side: DoubleSide,
		blending: AdditiveBlending,
		uniforms: {
			u_key: { value: new Vector3(...KEY_LIGHT) },
			u_half: { value: new Vector3(half, half, half) },
			u_hit: { value: new Vector3() },
			u_hitAge: { value: 0 },
			u_hitGain: { value: 0 },
		},
	});
}

function guestMaterial() {
	return new ShaderMaterial({
		vertexShader: SOLID_VERTEX_SHADER,
		fragmentShader: GLASS_CORE_FRAGMENT_SHADER,
		uniforms: {
			u_light: { value: GUEST.light },
			u_low: { value: GUEST.low },
			u_high: { value: GUEST.high },
			u_key: { value: new Vector3(...KEY_LIGHT) },
			u_strip: { value: new Vector3(...GUEST.strip) },
			u_half: { value: GUEST.size / 2 },
		},
	});
}

function createHost() {
	const { width, depth } = hostSize();
	const rig = new Group();
	const slab = new Mesh(
		createSlabGeometry(),
		surfaceMaterial({
			base: SLAB.base,
			diffuse: SLAB.diffuse,
			grid: SLAB.grid,
			gridStep: HOST.cell / SLAB.gridDivisions,
			gridAbove: SLAB.gridAbove,
		})
	);
	slab.position.y = -HOST.slabHeight / 2;
	const plinth = new Mesh(
		createPlinthGeometry(),
		surfaceMaterial({ base: PLINTH.base, diffuse: PLINTH.diffuse })
	);
	plinth.position.y = -HOST.slabHeight - HOST.plinthHeight / 2 + 0.03;
	rig.add(slab, plinth);

	const shellGeometry = createShellGeometry();
	const guestGeometry = createGuestGeometry();
	const probeGeometry = new SphereGeometry(PROBE.size, ...PROBE_SEGMENTS);
	const probeMaterial = new ShaderMaterial({
		vertexShader: SOLID_VERTEX_SHADER,
		fragmentShader: PROBE_FRAGMENT_SHADER,
		uniforms: { u_light: { value: PROBE.light } },
	});
	const cells: Cell[] = cellCenters().map((center, index) => {
		const shell = new Mesh(shellGeometry, shellMaterial());
		shell.position.copy(center);
		shell.renderOrder = SHELL_RENDER_ORDER;
		const guest = new Mesh(guestGeometry, guestMaterial());
		guest.position.copy(center);
		const probe = new Mesh(probeGeometry, probeMaterial);
		probe.visible = false;
		rig.add(shell, guest, probe);
		return { shell, guest, probe, center, seed: index * GUEST.seedStep };
	});
	return { rig, cells, width, depth };
}

function createFloor() {
	const floor = new Mesh(
		new PlaneGeometry(FLOOR.size, FLOOR.size),
		surfaceMaterial({
			base: FLOOR.base,
			diffuse: 0,
			grid: FLOOR.grid,
			gridStep: FLOOR.gridStep,
			fadeRadius: FLOOR.fadeRadius,
		})
	);
	floor.rotation.x = -Math.PI / 2;
	floor.position.y = -HOST.slabHeight - HOST.plinthHeight + FLOOR.drop;
	return floor;
}

function createDust(width: number, depth: number) {
	const mesh = new InstancedMesh(
		new IcosahedronGeometry(DUST.size, 0),
		new ShaderMaterial({
			vertexShader: ENVIRONMENT_VERTEX_SHADER,
			fragmentShader: DUST_FRAGMENT_SHADER,
			uniforms: {
				u_level: { value: DUST.level },
				u_diffuse: { value: DUST.diffuse },
				u_key: { value: new Vector3(...KEY_LIGHT) },
			},
		}),
		DUST.count
	);
	const seeds = Array.from({ length: DUST.count }, (_, index) => ({
		x: (((index * GOLDEN_RATIO) % 1) * 2 - 1) * width * DUST.spreadWidth,
		z: (((index * PLASTIC_RATIO) % 1) * 2 - 1) * depth * DUST.spreadDepth,
		y: DUST.floor + ((index * SILVER_SEED) % 1) * DUST.height,
		speed: DUST.speed + ((index * BRONZE_SEED) % 1) * DUST.speedRange,
	}));
	return { mesh, seeds };
}

function bell(value: number, width: number) {
	return Math.exp(-((value / width) ** 2));
}

function createHostScene(canvas: HTMLCanvasElement) {
	const created = createDitherStage(canvas, {
		supersample: RENDER.supersample,
		glow: RENDER.glow,
		glowRadius: RENDER.glowRadius,
		fade: RENDER.fade,
		structureTones: HOST_TONES,
	});
	if (!created) return null;
	const stage: DitherStage = created;

	const scene = new Scene();
	const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
	const host = createHost();
	scene.add(host.rig, createFloor());
	const dust = createDust(host.width, host.depth);
	scene.add(dust.mesh);

	const matrix = new Matrix4();
	const impact = new Vector3();
	const reach = HOST.cell / 2 - PROBE.inset;

	function resize(columns: number, rows: number) {
		const aspect = columns / rows;
		stage.resize(columns, rows);
		camera.aspect = aspect;
		const tan = Math.tan(MathUtils.degToRad(CAMERA.fov / 2));
		const extent = host.width * HOST.extentShare;
		const distance = Math.max(
			extent / (CAMERA.widthShare * tan * aspect),
			CAMERA.minimumHalfHeight / (CAMERA.heightShare * tan)
		);
		camera.position.set(
			0,
			Math.sin(CAMERA.pitch) * distance,
			Math.cos(CAMERA.pitch) * distance
		);
		camera.lookAt(0, CAMERA.lookHeight, 0);
		camera.updateProjectionMatrix();
	}

	function restGuests(seconds: number) {
		for (const cell of host.cells) {
			cell.guest.position.y =
				cell.center.y +
				Math.sin(seconds * GUEST.bobSpeed + cell.seed) * GUEST.bob;
			cell.guest.rotation.set(
				GUEST.tilt + cell.seed,
				seconds * GUEST.spin + cell.seed,
				GUEST.roll
			);
			cell.guest.material.uniforms.u_light.value = GUEST.light;
			cell.shell.material.uniforms.u_hitGain.value = 0;
			cell.probe.visible = false;
		}
	}

	function fireProbe(slot: number, seconds: number) {
		const age = seconds - slot * PROBE.everySeconds;
		const index = PROBE.order[slot % PROBE.order.length];
		const cell = host.cells[index];
		const [alongX, alongZ] = PROBE.directions[index];
		const guestLight = cell.guest.material.uniforms.u_light;
		guestLight.value = Math.max(
			guestLight.value,
			GUEST.light + PROBE.flash * bell(age - PROBE.flashAt, PROBE.flashWidth)
		);
		if (age < PROBE.travelSeconds) {
			const t = age / PROBE.travelSeconds;
			const eased = t * t * (3 - 2 * t);
			const distance = PROBE.start + eased * (reach - PROBE.start);
			cell.probe.visible = true;
			cell.probe.position.set(
				cell.center.x + alongX * distance,
				cell.guest.position.y + Math.sin(t * Math.PI) * PROBE.arc,
				cell.center.z + alongZ * distance
			);
			return;
		}
		if (age >= PROBE.travelSeconds + PROBE.rippleSeconds) return;
		const uniforms = cell.shell.material.uniforms;
		impact.set(
			cell.center.x + alongX * reach,
			cell.guest.position.y,
			cell.center.z + alongZ * reach
		);
		host.rig.localToWorld(impact);
		uniforms.u_hit.value.copy(impact);
		uniforms.u_hitAge.value = (age - PROBE.travelSeconds) * PROBE.rippleRate;
		uniforms.u_hitGain.value = 1;
	}

	function placeDust(seconds: number) {
		dust.seeds.forEach((seed, index) => {
			matrix.makeTranslation(
				seed.x + Math.sin(seconds * DUST.swaySpeed + index) * DUST.sway,
				seed.y + ((seconds * seed.speed) % 1) * DUST.rise,
				seed.z
			);
			dust.mesh.setMatrixAt(index, matrix);
		});
		dust.mesh.instanceMatrix.needsUpdate = true;
	}

	function render(seconds: number) {
		host.rig.rotation.y =
			HOST.yaw + Math.sin(seconds * HOST.yawSpeed) * HOST.yawSwing;
		host.rig.updateMatrixWorld();
		restGuests(seconds);
		const slot = Math.floor(seconds / PROBE.everySeconds);
		if (slot > 0) fireProbe(slot - 1, seconds);
		if (slot >= 0) fireProbe(slot, seconds);
		placeDust(seconds);
		stage.render(scene, camera);
	}

	return { resize, render };
}

export function createSecurityPlayer(root: HTMLElement) {
	return playScene(root, createHostScene, {
		frameRate: HOST_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}
