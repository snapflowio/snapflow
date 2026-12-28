/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DeployTarget,
	type Environment,
	type MachineFull,
	type Service,
	type ServiceListItem,
	ServiceRuntimeState,
	ServiceStatus,
} from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import { workloadMachineLabel } from '#lib/features/workloads/lib/workload-machine.ts';
import { pluralize } from '#lib/utils/text.ts';

const DEPLOY_TARGET_LABEL: Readonly<Record<DeployTarget, string>> = {
	[DeployTarget.Auto]: 'Automatic placement',
	[DeployTarget.Machine]: 'Specific machine',
};

export const APP_NAME_INFO =
	'DNS name of the service on the environment network';
const PLACEMENT_SEPARATOR = ' · ';

const VISIBLE_DEPLOY_STATUSES: ReadonlySet<ServiceStatus> = new Set([
	ServiceStatus.Running,
	ServiceStatus.Error,
]);

const DEPLOY_STATUS_BADGE: Readonly<Record<ServiceStatus, BadgeVariant>> = {
	[ServiceStatus.Idle]: 'neutral',
	[ServiceStatus.Running]: 'warning',
	[ServiceStatus.Done]: 'success',
	[ServiceStatus.Error]: 'error',
};

const DEPLOY_STATUS_LABEL: Readonly<Record<ServiceStatus, string>> = {
	[ServiceStatus.Idle]: 'Not deployed',
	[ServiceStatus.Running]: 'Deploying',
	[ServiceStatus.Done]: 'Deployed',
	[ServiceStatus.Error]: 'Deploy failed',
};

const SERVICE_STATE_LABEL: Readonly<Record<ServiceRuntimeState, string>> = {
	[ServiceRuntimeState.Stopped]: 'Stopped',
	[ServiceRuntimeState.Starting]: 'Starting',
	[ServiceRuntimeState.Running]: 'Running',
	[ServiceRuntimeState.Unhealthy]: 'Unhealthy',
	[ServiceRuntimeState.Unreachable]: 'Unreachable',
	[ServiceRuntimeState.Degraded]: 'Degraded',
	[ServiceRuntimeState.Crashed]: 'Failed',
	[ServiceRuntimeState.MachineUnavailable]: 'Machine unavailable',
	[ServiceRuntimeState.StoppedForFunds]: 'Stopped for funds',
};

export function serviceStateLabel(state: ServiceRuntimeState): string {
	return SERVICE_STATE_LABEL[state];
}

export const SERVICE_STATE_OPTIONS = Object.values(ServiceRuntimeState).map(
	(state) => ({ value: state, label: SERVICE_STATE_LABEL[state] })
);

export const SERVICE_DEPLOY_STATUS_OPTIONS = Object.values(ServiceStatus).map(
	(status) => ({ value: status, label: DEPLOY_STATUS_LABEL[status] })
);

export function serviceDeployTargetLabel(
	service: Service,
	environmentTarget: DeployTarget | undefined
): string {
	return DEPLOY_TARGET_LABEL[
		service.deployTargetOverride ?? environmentTarget ?? DeployTarget.Auto
	];
}

export function serviceReplicasLabel(service: Service): string {
	return pluralize(service.replicas, 'replica');
}

export function serviceDeployStatusVisible(service: Service): boolean {
	return VISIBLE_DEPLOY_STATUSES.has(service.status);
}

export function serviceDeployStatusLabel({
	status,
}: Pick<Service, 'status'>): string {
	return DEPLOY_STATUS_LABEL[status];
}

export function serviceDeployStatusBadge({
	status,
}: Pick<Service, 'status'>): BadgeVariant {
	return DEPLOY_STATUS_BADGE[status];
}

export function serviceMachineId(
	service: Service,
	environment: Environment | undefined
): string | null {
	return (
		service.runningMachineId ??
		(service.deployTargetOverride
			? service.machineId
			: (environment?.machineId ?? null))
	);
}

export function serviceListMachineId({
	runningMachineId,
	effectiveMachineId,
}: ServiceListItem): string | null {
	return runningMachineId ?? effectiveMachineId;
}

export function servicePlacementLabel(
	machineId: string | null,
	machine: MachineFull | null
): string {
	return [
		workloadMachineLabel(machineId, machine),
		formatLocation(machine?.location),
	]
		.filter(Boolean)
		.join(PLACEMENT_SEPARATOR);
}
