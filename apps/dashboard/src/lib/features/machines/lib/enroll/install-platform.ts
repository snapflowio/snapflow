/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreatedMachineEnrollmentKey } from '@snapflow/api-client';

export const InstallPlatform = {
	Linux: 'linux',
	Windows: 'windows',
} as const;

export type InstallPlatform =
	(typeof InstallPlatform)[keyof typeof InstallPlatform];

const WINDOWS_LABEL = 'Windows (beta)';

export const INSTALL_PLATFORM_OPTIONS = [
	{ value: InstallPlatform.Linux, label: 'Linux' },
	{ value: InstallPlatform.Windows, label: WINDOWS_LABEL },
] as const;

const MACHINE_REQUIREMENT = {
	[InstallPlatform.Linux]:
		'A Linux machine with KVM, or a rented Linux server without it that runs containers with gVisor.',
	[InstallPlatform.Windows]:
		'Linux with KVM, a rented Linux server without it that runs containers with gVisor, or Windows 11 (beta) with virtualization turned on.',
} as const;

function offeredPlatform(windowsEnabled: boolean): InstallPlatform {
	return windowsEnabled ? InstallPlatform.Windows : InstallPlatform.Linux;
}

export function machineRequirement(windowsEnabled: boolean): string {
	return MACHINE_REQUIREMENT[offeredPlatform(windowsEnabled)];
}

const ENROLLMENT_OUTCOME =
	'The agent installs as a service, benchmarks the machine and lists it once approved.';

export function windowsOffered(
	created: CreatedMachineEnrollmentKey | null
): boolean {
	return created !== null && created.windowsInstallCommand !== null;
}

export function addMachineDescription(windowsEnabled: boolean): string {
	return `${machineRequirement(windowsEnabled)} ${ENROLLMENT_OUTCOME}`;
}

export function installCommandFor(
	created: CreatedMachineEnrollmentKey,
	platform: InstallPlatform
): string {
	if (
		platform === InstallPlatform.Windows &&
		created.windowsInstallCommand !== null
	) {
		return created.windowsInstallCommand;
	}
	return created.installCommand;
}
