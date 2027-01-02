/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type MachineFull,
	MachineHypervisorKind,
	type MachineTrust,
} from '@snapflow/api-client';
import type { NoticeTone } from '#lib/components/ui/notice.svelte';
import {
	CONTAINER_ISOLATION_LABEL,
	type IsolationCopy,
	VIRTUAL_MACHINE_ISOLATION_LABEL,
} from '#lib/features/listings/lib/listing-format.ts';
import { sentenceCase } from '#lib/utils/text.ts';

const IsolationReason = {
	Required: 'isolation_probe_required',
	Failed: 'isolation_probe_failed',
} as const;

const REASON_WORD_SEPARATOR = '-';
const UNKNOWN_BLOCKER = 'The check could not run';

const BLOCKER_LABELS: Readonly<Record<string, string>> = {
	internet: 'A workload could not reach the internet',
	'machine-lan': 'A workload could reach this machine on your network',
	'machine-transit': 'A workload could reach this machine',
	'machine-public': 'A workload could reach this machine at its public address',
	gateway: 'A workload could reach this machine through its gateway',
	'other-sandbox': 'A workload could reach another workload',
	'other-environment': 'A workload could reach another environment',
	environment: 'Workloads of one environment could not reach each other',
	'detached-from-environment':
		'A workload could still reach an environment it had left',
	'spoofed-ip': 'A workload could use a false IP address',
	'spoofed-mac': 'A workload could use a false MAC address',
	'workload-confinement':
		'A process of a workload had more rights on this machine than it should',
	'cpu-mitigations': 'CPU mitigations',
	failed: UNKNOWN_BLOCKER,
};

function blockerLabel(blockedBy: string | null): string {
	if (blockedBy === null) return UNKNOWN_BLOCKER;
	return (
		BLOCKER_LABELS[blockedBy] ??
		sentenceCase(blockedBy.replaceAll(REASON_WORD_SEPARATOR, ' '))
	);
}

const MACHINE_ISOLATION_KINDS: Readonly<
	Record<MachineHypervisorKind, IsolationCopy>
> = {
	[MachineHypervisorKind.Kvm]: {
		label: VIRTUAL_MACHINE_ISOLATION_LABEL,
		info: 'Every workload runs in its own virtual machine with KVM.',
	},
	[MachineHypervisorKind.HyperV]: {
		label: VIRTUAL_MACHINE_ISOLATION_LABEL,
		info: 'Every workload runs in its own virtual machine with Hyper-V.',
	},
	[MachineHypervisorKind.Gvisor]: {
		label: CONTAINER_ISOLATION_LABEL,
		info: 'This server has no hardware virtualization, so workloads of different customers run in gVisor containers. Customers see this label, and automatic placement uses this machine only for customers who allow it.',
	},
};

export function machineIsolationKind({
	runtimeCapabilities,
}: Pick<MachineFull, 'runtimeCapabilities'>): IsolationCopy | null {
	return runtimeCapabilities
		? MACHINE_ISOLATION_KINDS[runtimeCapabilities.hypervisorKind]
		: null;
}

export interface MachineIsolationNotice {
	tone: NoticeTone;
	title: string;
	description: string;
	info?: string;
}

export function machineIsolation({
	isolationBlockedBy,
	qualificationReasons,
}: Pick<
	MachineTrust,
	'isolationBlockedBy' | 'qualificationReasons'
>): MachineIsolationNotice | null {
	if (qualificationReasons.includes(IsolationReason.Failed)) {
		return {
			tone: 'warning',
			title: 'Isolation check failed',
			description:
				'This machine gets no new work until it passes. Snapflow tries again on its own after you fix the cause.',
			info: `Blocked by: ${blockerLabel(isolationBlockedBy)}.`,
		};
	}
	if (qualificationReasons.includes(IsolationReason.Required)) {
		return {
			tone: 'info',
			title: 'Isolation check not done yet',
			description:
				'This machine gets no new work until it passes. Snapflow runs the check on its own, and again after an update of Snapflow or Windows.',
		};
	}
	return null;
}
