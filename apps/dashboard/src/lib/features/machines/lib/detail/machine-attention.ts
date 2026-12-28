/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Machine,
	type MachineFull,
	MachineState,
	type MachineTrust,
	MachineTrustStage,
	MachineUpdatePhase,
} from '@snapflow/api-client';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import type { NoticeTone } from '#lib/components/ui/notice.svelte';
import { hostRevocationNotice } from '#lib/features/machines/lib/machine-revocation.ts';
import { pluralize, sentenceCase } from '#lib/utils/text.ts';
import { maintenanceWindowLabel } from './host-settings.ts';
import { failedDiagnostics } from './machine-health.ts';
import { machineIsolation } from './machine-isolation.ts';

export const MachineAttentionKind = {
	Revocation: 'revocation',
	Offline: 'offline',
	Qualification: 'qualification',
	PaymentHold: 'payment-hold',
	Decommissioning: 'decommissioning',
	StaffPause: 'staff-pause',
	Update: 'update',
} as const;

export type MachineAttentionKind =
	(typeof MachineAttentionKind)[keyof typeof MachineAttentionKind];

type AttentionMachine = Machine &
	Partial<Pick<MachineFull, 'retiringVolumes' | 'revocation'>>;

export interface MachineAttention {
	kind: MachineAttentionKind;
	tone: NoticeTone;
	title: string;
	info?: string;
	description?: string;
}

function revocation(machine: AttentionMachine): MachineAttention | null {
	const notice = hostRevocationNotice(machine.revocation);
	return notice && { kind: MachineAttentionKind.Revocation, ...notice };
}

const OFFLINE_STATES: ReadonlySet<MachineState> = new Set([
	MachineState.Unresponsive,
	MachineState.Disabled,
	MachineState.Revoked,
]);
const RETIRED_STATES: ReadonlySet<MachineState> = new Set([
	MachineState.Disabled,
	MachineState.Revoked,
]);
const NEVER_CHECKED = 'It has not checked in yet.';

function offlineInfo(machine: Machine): string {
	if (RETIRED_STATES.has(machine.state) && machine.readinessReason) {
		return machine.readinessReason;
	}
	return machine.lastChecked
		? `Last checked ${formatRelativeTime(machine.lastChecked).toLowerCase()}.`
		: NEVER_CHECKED;
}

function offline(machine: Machine): MachineAttention | null {
	if (!OFFLINE_STATES.has(machine.state)) return null;
	return {
		kind: MachineAttentionKind.Offline,
		tone: 'error',
		title: 'Machine is offline',
		info: offlineInfo(machine),
	};
}

export function placementRestricted(trust: MachineTrust): boolean {
	return trust.trustStage === MachineTrustStage.Restricted;
}

function qualification(
	machine: Machine,
	trust: MachineTrust | undefined
): MachineAttention | null {
	const failedChecks = failedDiagnostics(machine.diagnostics?.checks ?? []);
	if (machine.state === MachineState.Failed || failedChecks > 0) {
		return {
			kind: MachineAttentionKind.Qualification,
			tone: 'warning',
			title:
				failedChecks > 0
					? `${pluralize(failedChecks, 'readiness check')} failing`
					: 'Readiness checks failing',
			info: machine.readinessReason,
		};
	}
	if (trust && placementRestricted(trust)) {
		return {
			kind: MachineAttentionKind.Qualification,
			tone: 'warning',
			title: 'Placement is restricted',
			info: trust.restrictionReason
				? sentenceCase(trust.restrictionReason)
				: undefined,
		};
	}
	return null;
}

function isolation(trust: MachineTrust | undefined): MachineAttention | null {
	const notice = trust ? machineIsolation(trust) : null;
	return notice && { kind: MachineAttentionKind.Qualification, ...notice };
}

function paymentHold(machine: Machine): MachineAttention | null {
	const holds = machine.paymentHolds?.holds.length ?? 0;
	if (holds === 0) return null;
	return {
		kind: MachineAttentionKind.PaymentHold,
		tone: 'warning',
		title: `${pluralize(holds, 'workload')} on payment hold`,
		info: 'Open health to see why each one is held.',
	};
}

function staffPause(machine: Machine): MachineAttention | null {
	if (!machine.staffPauseReason) return null;
	return {
		kind: MachineAttentionKind.StaffPause,
		tone: 'warning',
		title: 'Snapflow paused this machine',
		description: `It takes no new sandboxes or services until Snapflow lifts the pause. What already runs on it keeps running. Reason: ${machine.staffPauseReason}`,
	};
}

function decommissioning(machine: AttentionMachine): MachineAttention | null {
	if (!machine.draining) return null;
	const retiringVolumes = machine.retiringVolumes ?? 0;
	if (retiringVolumes > 0) {
		return {
			kind: MachineAttentionKind.Decommissioning,
			tone: 'info',
			title: `Backing up ${pluralize(retiringVolumes, 'customer volume')}`,
			info: 'Decommissioning finishes once each volume stored here has a final backup. Keep the machine online until then; if it goes offline first, volumes without one are lost.',
		};
	}
	return {
		kind: MachineAttentionKind.Decommissioning,
		tone: 'info',
		title: 'Decommissioning',
		info: 'No new sandboxes or services are placed here, and what still runs is moved or stopped.',
	};
}

function update(machine: Machine): MachineAttention | null {
	const status = machine.updateStatus;
	if (status?.phase !== MachineUpdatePhase.Staged || !status.candidate) {
		return null;
	}
	return {
		kind: MachineAttentionKind.Update,
		tone: 'info',
		title: `Update ${status.candidate.version} is staged`,
		info: `It installs in the maintenance window, ${maintenanceWindowLabel(machine.hostSettings)}.`,
	};
}

export function machineAttention(
	machine: AttentionMachine,
	trust?: MachineTrust
): MachineAttention | null {
	return (
		revocation(machine) ??
		offline(machine) ??
		staffPause(machine) ??
		qualification(machine, trust) ??
		paymentHold(machine) ??
		decommissioning(machine) ??
		isolation(trust) ??
		update(machine)
	);
}

export function machineNeedsAttention(machine: Machine): boolean {
	const attention = machineAttention(machine);
	return attention !== null && attention.tone !== 'info';
}

export function machineOnline(machine: Machine): boolean {
	return (
		!OFFLINE_STATES.has(machine.state) &&
		machine.state !== MachineState.Decommissioned
	);
}
