/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import type {
	MachineHostSettingsDocumentDto,
	MachineHostSettingsDto,
	MachineMaintenanceWindowDto,
	MachineTrafficPolicyDto,
} from '../../dto/machine-host-settings.dto';
import type { MachineRuntimePolicyDto } from '../../dto/machine-runtime-policy.dto';
import type { Machine } from '../../entities/machine.entity';
import type { MachineHostSettings } from '../../entities/machine-host-settings.embeddable';

function maintenanceWindow(
	columns: MachineHostSettings
): MachineMaintenanceWindowDto | null {
	const startMinuteUtc = columns.maintenanceWindowStartMinute;
	const durationMinutes = columns.maintenanceWindowDurationMinutes;
	if (startMinuteUtc === null || durationMinutes === null) return null;
	return { startMinuteUtc, durationMinutes };
}

export function machineHostSettings(
	columns: MachineHostSettings
): MachineHostSettingsDto {
	return {
		maintenanceWindow: maintenanceWindow(columns),
		offer: {
			vcpus: columns.offeredVcpus,
			memoryGiB: columns.offeredMemoryGib,
			diskGiB: columns.offeredDiskGib,
		},
		rentGpu: columns.rentGpu,
		rentGpuOnlyWhenIdle: columns.rentGpuOnlyWhenIdle,
		maxUnpostedMicroUsd: columns.maxUnpostedMicroUsd,
	};
}

export function applyMachineHostSettings(
	columns: MachineHostSettings,
	settings: MachineHostSettingsDto
): void {
	columns.maintenanceWindowStartMinute =
		settings.maintenanceWindow?.startMinuteUtc ?? null;
	columns.maintenanceWindowDurationMinutes =
		settings.maintenanceWindow?.durationMinutes ?? null;
	columns.offeredVcpus = settings.offer.vcpus;
	columns.offeredMemoryGib = settings.offer.memoryGiB;
	columns.offeredDiskGib = settings.offer.diskGiB;
	columns.rentGpu = settings.rentGpu;
	columns.rentGpuOnlyWhenIdle = settings.rentGpuOnlyWhenIdle;
	columns.maxUnpostedMicroUsd = settings.maxUnpostedMicroUsd;
}

export function machineHostSettingsDocument(
	{
		hostSettings,
		stoppedGpuCards,
	}: Pick<Machine, 'hostSettings' | 'stoppedGpuCards'>,
	traffic: MachineTrafficPolicyDto,
	publicAddresses: string[],
	edgeAddresses: string[],
	runtimePolicy: MachineRuntimePolicyDto
): MachineHostSettingsDocumentDto {
	const { offer, rentGpu, rentGpuOnlyWhenIdle, maxUnpostedMicroUsd } =
		machineHostSettings(hostSettings);
	const document = {
		offer,
		rentGpu,
		rentGpuOnlyWhenIdle,
		stoppedGpuCards,
		maxUnpostedMicroUsd,
		traffic,
		publicAddresses,
		edgeAddresses,
		runtimePolicy,
	};
	return {
		digest: canonicalJsonDigest(document),
		...document,
	};
}
