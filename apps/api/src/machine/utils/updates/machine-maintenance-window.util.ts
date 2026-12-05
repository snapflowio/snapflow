/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MINUTES_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { MACHINE_MAINTENANCE_WINDOW } from '@snapflow/schemas/machine/constants/machine-host-settings.constants';
import type { MachineMaintenanceWindowDto } from '../../dto/machine-host-settings.dto';
import type { MachineHostSettings } from '../../entities/machine-host-settings.embeddable';
import { machineHostSettings } from '../host-settings/machine-host-settings.util';

const DEFAULT_MAINTENANCE_WINDOW: MachineMaintenanceWindowDto = {
	startMinuteUtc: MACHINE_MAINTENANCE_WINDOW.DEFAULT_START_MINUTE_UTC,
	durationMinutes: MACHINE_MAINTENANCE_WINDOW.DEFAULT_DURATION_MINUTES,
};

export function effectiveMaintenanceWindow(
	columns: MachineHostSettings
): MachineMaintenanceWindowDto {
	return (
		machineHostSettings(columns).maintenanceWindow ?? DEFAULT_MAINTENANCE_WINDOW
	);
}

export function maintenanceWindowContains(
	window: MachineMaintenanceWindowDto,
	at: Date
): boolean {
	const { MINUTES_PER_DAY } = MACHINE_MAINTENANCE_WINDOW;
	const minute = at.getUTCHours() * MINUTES_PER_HOUR + at.getUTCMinutes();
	const sinceOpen =
		(minute - window.startMinuteUtc + MINUTES_PER_DAY) % MINUTES_PER_DAY;
	return sinceOpen < window.durationMinutes;
}
