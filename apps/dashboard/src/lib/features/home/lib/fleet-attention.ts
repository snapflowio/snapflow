/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine, Sandbox } from '@snapflow/api-client';
import {
	machineAttention,
	machineNeedsAttention,
} from '#lib/features/machines/lib/machine-attention.ts';
import { MachineListView } from '#lib/features/machines/lib/machine-list-params.ts';
import { SandboxView } from '#lib/features/sandboxes/lib/sandbox-list-schema.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import {
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export const FleetAttentionId = {
	Machines: 'machines-attention',
	Sandboxes: 'sandboxes-attention',
} as const;

const VIEW_PARAM = 'view';

function listViewHref(path: Path, view: string): string {
	return `${resolvePath(path)}?${new URLSearchParams({ [VIEW_PARAM]: view })}`;
}

function needsAttentionTitle(
	count: number,
	singular: string,
	plural: string
): string {
	return `${pluralize(count, singular, plural)} ${count === 1 ? 'needs' : 'need'} attention`;
}

export function machinesAttentionItem(
	machines: readonly Machine[]
): AttentionItem | null {
	const flagged = machines.filter(machineNeedsAttention);
	if (flagged.length === 0) return null;
	const offline = flagged.some(
		(machine) => machineAttention(machine)?.tone === 'error'
	);
	return {
		id: FleetAttentionId.Machines,
		area: AttentionArea.Machines,
		severity: AttentionSeverity.Action,
		tone: offline ? 'error' : 'warning',
		title: needsAttentionTitle(flagged.length, 'machine', 'machines'),
		description: 'Offline, failing readiness checks or holding sandboxes.',
		action: {
			label: 'View machines',
			href: listViewHref(Path.MACHINES, MachineListView.Attention),
		},
		global: false,
		count: flagged.length,
	};
}

export function sandboxesAttentionItem(
	sandboxes: readonly Sandbox[]
): AttentionItem | null {
	if (sandboxes.length === 0) return null;
	return {
		id: FleetAttentionId.Sandboxes,
		area: AttentionArea.Sandboxes,
		severity: AttentionSeverity.Action,
		tone: 'warning',
		title: needsAttentionTitle(sandboxes.length, 'sandbox', 'sandboxes'),
		description: 'Failed, waiting for an unavailable machine or recoverable.',
		action: {
			label: 'View sandboxes',
			href: listViewHref(Path.SANDBOXES, SandboxView.Attention),
		},
		global: false,
		count: sandboxes.length,
	};
}
