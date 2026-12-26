/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MACHINE_ENROLLMENT_TOKEN_ENVIRONMENT,
	MACHINE_INSTALL_SCRIPT_PATH,
	MACHINE_WINDOWS_INSTALL_SCRIPT_PATH,
} from '../../constants/machine-enrollment.constants';

export function machineInstallCommand(
	websiteUrl: string,
	token: string
): string {
	const scriptUrl = new URL(MACHINE_INSTALL_SCRIPT_PATH, websiteUrl);
	return `curl -fsSL ${scriptUrl.toString()} | ${MACHINE_ENROLLMENT_TOKEN_ENVIRONMENT}=${token} sh`;
}

export function machineWindowsInstallCommand(
	websiteUrl: string,
	token: string
): string {
	const scriptUrl = new URL(MACHINE_WINDOWS_INSTALL_SCRIPT_PATH, websiteUrl);
	return `$env:${MACHINE_ENROLLMENT_TOKEN_ENVIRONMENT}=${powerShellLiteral(token)}; irm ${scriptUrl.toString()} | iex`;
}

function powerShellLiteral(value: string): string {
	return `'${value.replaceAll("'", "''")}'`;
}
