/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BoxGeometry,
	CylinderGeometry,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	MathUtils,
	Matrix4,
	Mesh,
	PerspectiveCamera,
	PlaneGeometry,
	Quaternion,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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
	ACTIVITY,
	BEADS,
	CAMERA,
	FIELD,
	FIELD_FRAME_RATE,
	FIELD_TONES,
	KEY_LIGHT,
	PAYOUT,
	RENDER,
	STILL_SECONDS,
} from './hosts-config';
import {
	BEAD_FRAGMENT_SHADER,
	FLOOR_FRAGMENT_SHADER,
	FLOOR_VERTEX_SHADER,
	MACHINE_FRAGMENT_SHADER,
	MACHINE_VERTEX_SHADER,
} from './hosts-shaders';

const BEAD_SEGMENTS = [6, 4] as const;
const STEM_SEGMENTS = 8;
const HIDDEN_SCALE = 0.0001;
const PAYOUT_TILT = [0.6, 0.7, 0.2] as const;
const BREATH_SPEED = 0.8;
const BOB_SPEED = 0.6;

type Machine = {
	top: Vector3;
	period: number;
	phase: number;
	duty: number;
};

type Bead = {
	machine: number;
	offset: number;
};

function hash(seed: number) {
	const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
	return value - Math.floor(value);
}

function activity(machine: Machine, seconds: number) {
	const cycle = (seconds / machine.period + machine.phase) % 1;
	if (cycle > machine.duty) return 0;
	const wake = ACTIVITY.wakeSeconds / machine.period;
	return Math.min(1, cycle / wake, (machine.duty - cycle) / wake);
}

function createFloor() {
	const floor = new Mesh(
		new PlaneGeometry(FIELD.floorSize, FIELD.floorSize),
		new ShaderMaterial({
			vertexShader: FLOOR_VERTEX_SHADER,
			fragmentShader: FLOOR_FRAGMENT_SHADER,
		})
	);
	floor.rotation.x = -Math.PI / 2;
	return floor;
}

function createField() {
	const half = new Vector3(...FIELD.half);
	const geometry = new BoxGeometry(half.x * 2, half.y * 2, half.z * 2);
	const count = FIELD.columns * FIELD.rows;
	const fills = new Float32Array(count);
	const seeds = new Float32Array(count);
	const material = new ShaderMaterial({
		vertexShader: MACHINE_VERTEX_SHADER,
		fragmentShader: MACHINE_FRAGMENT_SHADER,
		uniforms: {
			u_key: { value: new Vector3(...KEY_LIGHT) },
			u_time: { value: 0 },
			u_half: { value: half },
		},
	});
	const mesh = new InstancedMesh(geometry, material, count);
	const matrix = new Matrix4();
	const machines: Machine[] = [];
	for (let row = 0; row < FIELD.rows; row++) {
		for (let column = 0; column < FIELD.columns; column++) {
			const index = row * FIELD.columns + column;
			const height =
				hash(index + 50) > 1 - FIELD.tallChance ? FIELD.tallScale : 1;
			const x =
				(column - (FIELD.columns - 1) / 2) * FIELD.pitch + FIELD.offsetX;
			const z = FIELD.frontZ - row * FIELD.pitch;
			matrix.makeScale(1, height, 1).setPosition(x, half.y * height, z);
			mesh.setMatrixAt(index, matrix);
			seeds[index] = hash(index + 1);
			const busy = hash(index + 41) > 1 - ACTIVITY.busyChance;
			machines.push({
				top: new Vector3(x, half.y * 2 * height + 0.02, z),
				period: ACTIVITY.period + hash(index + 9) * ACTIVITY.periodRange,
				phase: hash(index + 23),
				duty: busy ? ACTIVITY.duty + hash(index + 77) * ACTIVITY.dutyRange : 0,
			});
		}
	}
	const fill = new InstancedBufferAttribute(fills, 1);
	geometry.setAttribute('a_fill', fill);
	geometry.setAttribute('a_seed', new InstancedBufferAttribute(seeds, 1));
	return { mesh, material, machines, fills, fill };
}

function createPayout() {
	const group = new Group();
	const core = new Mesh(
		new RoundedBoxGeometry(
			PAYOUT.size,
			PAYOUT.size,
			PAYOUT.size,
			PAYOUT.segments,
			PAYOUT.radius
		),
		new ShaderMaterial({
			vertexShader: SOLID_VERTEX_SHADER,
			fragmentShader: GLASS_CORE_FRAGMENT_SHADER,
			uniforms: {
				u_light: { value: PAYOUT.light },
				u_low: { value: PAYOUT.low },
				u_high: { value: PAYOUT.high },
				u_key: { value: new Vector3(...KEY_LIGHT) },
				u_strip: { value: new Vector3(...PAYOUT.strip) },
				u_half: { value: PAYOUT.size / 2 },
			},
		})
	);
	core.rotation.set(...PAYOUT_TILT);
	const stem = new Mesh(
		new CylinderGeometry(
			PAYOUT.stemRadius,
			PAYOUT.stemRadius,
			1,
			STEM_SEGMENTS
		),
		new ShaderMaterial({
			vertexShader: ENVIRONMENT_VERTEX_SHADER,
			fragmentShader: DUST_FRAGMENT_SHADER,
			uniforms: {
				u_level: { value: PAYOUT.stemLevel },
				u_diffuse: { value: PAYOUT.stemDiffuse },
				u_key: { value: new Vector3(...KEY_LIGHT) },
			},
		})
	);
	group.add(core, stem);
	return { group, core, stem };
}

function createBeads(machineCount: number) {
	const capacity = machineCount * BEADS.perMachineWide;
	const material = new ShaderMaterial({
		vertexShader: ENVIRONMENT_VERTEX_SHADER,
		fragmentShader: BEAD_FRAGMENT_SHADER,
		uniforms: { u_light: { value: BEADS.light } },
	});
	const mesh = new InstancedMesh(
		new SphereGeometry(BEADS.size, ...BEAD_SEGMENTS),
		material,
		capacity
	);
	return { mesh, beads: [] as Bead[] };
}

function seedBeads(machineCount: number, perMachine: number) {
	return Array.from({ length: machineCount * perMachine }, (_, index) => ({
		machine: Math.floor(index / perMachine),
		offset: (index % perMachine) / perMachine + hash(index + 7) * 0.08,
	}));
}

function createMachineField(canvas: HTMLCanvasElement) {
	const created = createDitherStage(canvas, {
		supersample: RENDER.supersample,
		glow: RENDER.glow,
		glowRadius: RENDER.glowRadius,
		fade: RENDER.fade,
		structureTones: FIELD_TONES,
	});
	if (!created) return null;
	const stage: DitherStage = created;

	const scene = new Scene();
	const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
	const field = createField();
	const payout = createPayout();
	const trail = createBeads(field.machines.length);
	scene.add(createFloor(), field.mesh, payout.group, trail.mesh);

	const target = new Vector3();
	const control = new Vector3();
	const position = new Vector3();
	const scale = new Vector3();
	const rotation = new Quaternion();
	const matrix = new Matrix4();

	function resize(columns: number, rows: number) {
		const aspect = columns / rows;
		stage.resize(columns, rows);
		const wide = aspect > CAMERA.wideAbove;
		const fit = wide ? CAMERA.wide : CAMERA.narrow;
		const tan = Math.tan(MathUtils.degToRad(CAMERA.fov / 2));
		const distance = Math.max(
			fit.halfWidth / (tan * aspect),
			CAMERA.minimumHalfHeight / tan
		);
		camera.aspect = aspect;
		camera.position.set(
			0,
			Math.sin(fit.pitch) * distance,
			Math.cos(fit.pitch) * distance + CAMERA.pullBack
		);
		camera.lookAt(...CAMERA.look);
		camera.updateProjectionMatrix();

		target.fromArray(wide ? PAYOUT.wide : PAYOUT.narrow);
		payout.group.position.copy(target);
		const stemHeight = target.y - PAYOUT.size / 2;
		payout.stem.scale.y = stemHeight;
		payout.stem.position.y = -stemHeight / 2 - PAYOUT.size / 2;

		const perMachine =
			columns * rows > BEADS.denseCells
				? BEADS.perMachineWide
				: BEADS.perMachineNarrow;
		trail.beads = seedBeads(field.machines.length, perMachine);
		trail.mesh.count = trail.beads.length;
	}

	function placeBead(bead: Bead, seconds: number) {
		const machine = field.machines[bead.machine];
		const along =
			(seconds / BEADS.travelSeconds + bead.offset + machine.phase * 3.1) % 1;
		const born = seconds - along * BEADS.travelSeconds;
		const live = activity(machine, born);
		if (live < 0.5) return 0;
		const start = machine.top;
		const riseTop = start.y + BEADS.riseHeight;
		if (along < BEADS.riseShare) {
			const rise = along / BEADS.riseShare;
			position.set(start.x, start.y + rise * (riseTop - start.y), start.z);
		} else {
			const t = (along - BEADS.riseShare) / (1 - BEADS.riseShare);
			const eased = t * t * (3 - 2 * t);
			const rest = 1 - eased;
			control.set(
				target.x - BEADS.approach,
				target.y + BEADS.approachLift,
				target.z
			);
			position.set(
				rest * rest * start.x +
					2 * rest * eased * control.x +
					eased * eased * target.x,
				rest * rest * riseTop +
					2 * rest * eased * control.y +
					eased * eased * target.y,
				rest * rest * start.z +
					2 * rest * eased * control.z +
					eased * eased * target.z
			);
		}
		const size =
			Math.min(1, along * 14, (1 - along) * 10) *
			(0.6 + 0.4 * along) *
			Math.min(1, live);
		return size;
	}

	function render(seconds: number) {
		field.material.uniforms.u_time.value = seconds;
		field.machines.forEach((machine, index) => {
			field.fills[index] = activity(machine, seconds);
		});
		field.fill.needsUpdate = true;

		let arriving = 0;
		trail.beads.forEach((bead, index) => {
			const size = placeBead(bead, seconds);
			scale.setScalar(Math.max(HIDDEN_SCALE, size));
			if (size > 0 && position.distanceToSquared(target) < 0.25) arriving++;
			matrix.compose(position, rotation, scale);
			trail.mesh.setMatrixAt(index, matrix);
		});
		trail.mesh.instanceMatrix.needsUpdate = true;

		payout.core.rotation.y = PAYOUT_TILT[1] + seconds * PAYOUT.spin;
		payout.core.position.y = Math.sin(seconds * BOB_SPEED) * PAYOUT.bob;
		payout.core.material.uniforms.u_light.value =
			PAYOUT.light +
			Math.min(PAYOUT.arrivalCap, arriving * PAYOUT.arrivalGain) +
			PAYOUT.breath *
				Math.exp(-((Math.sin(seconds * BREATH_SPEED) / 0.5) ** 2));
		stage.render(scene, camera);
	}

	return { resize, render };
}

export function createHostsPlayer(root: HTMLElement) {
	return playScene(root, createMachineField, {
		frameRate: FIELD_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}
