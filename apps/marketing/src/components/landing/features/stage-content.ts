/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { UiIconName } from '@/components/landing/vignette/ui-icon-paths';
import { MACHINES } from '@/components/landing/vignette/vignette-data';
import { RING, StageScene } from './stage-config';

const RING_MACHINE_COUNT = RING.machineSlots.length;
const NAME_SEPARATOR = '-';

function chipLabel(machine: (typeof MACHINES)[number]) {
	const source = machine.gpu ? machine.gpu.model : machine.name;
	return (source.split(/[\s-]/).at(-1) ?? source).toUpperCase();
}

export const RING_COMMAND = {
	subject: 'snapflow',
	separator: '.',
	first: 'quote()',
	final: 'create()',
} as const;

export const RING_MACHINES = MACHINES.slice(0, RING_MACHINE_COUNT).map(
	(machine, index) => ({
		slot: RING.machineSlots[index],
		label: chipLabel(machine),
		tooltip: machine.name.split(NAME_SEPARATOR).join(' '),
	})
);

const CAPABILITIES = [
	{ icon: 'terminalWindow', tooltip: 'Shell' },
	{ icon: 'image', tooltip: 'Snapshots' },
	{ icon: 'database', tooltip: 'Volumes' },
	{ icon: 'key', tooltip: 'Secrets' },
] as const satisfies readonly { icon: UiIconName; tooltip: string }[];

export const RING_CAPABILITIES = CAPABILITIES.map((capability, index) => ({
	...capability,
	slot: RING.capabilitySlots[index],
}));

export const GRID_COMMAND = {
	subject: 'sandbox.',
	action: 'start()',
} as const;

export const FLOW_LABELS = {
	hosts: 'HOSTS',
	machines: 'MACHINES',
	sandboxes: 'SANDBOXES',
} as const;

export const CodeTone = {
	Plain: 'plain',
	Keyword: 'keyword',
	Call: 'call',
	String: 'string',
	Number: 'number',
} as const;

export type CodeTone = (typeof CodeTone)[keyof typeof CodeTone];

export const CODE_SEGMENTS: readonly (readonly [string, CodeTone])[] = [
	['const', CodeTone.Keyword],
	[' sandbox = ', CodeTone.Plain],
	['await', CodeTone.Keyword],
	['\n  snapflow.', CodeTone.Plain],
	['create', CodeTone.Call],
	['({\n    image: ', CodeTone.Plain],
	['"node:22"', CodeTone.String],
	[',\n    resources: {\n      cpu: ', CodeTone.Plain],
	['8', CodeTone.Number],
	[', memory: ', CodeTone.Plain],
	['16', CodeTone.Number],
	[',\n    },\n  })\n', CodeTone.Plain],
	['await', CodeTone.Keyword],
	[' sandbox.process\n  .', CodeTone.Plain],
	['executeCommand', CodeTone.Call],
	['(\n    ', CodeTone.Plain],
	['"npm test"', CodeTone.String],
	[',\n  )', CodeTone.Plain],
];

export const PANEL_SCENES = [
	StageScene.Ring,
	StageScene.Grid,
	StageScene.Flow,
	StageScene.Code,
] as const;
