/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { containerIsolationSql } from '../utils/machine-tenancy.util';

export function placedMachineRuntimeSql(machineId: string): string {
	return `(
		SELECT json_build_object(
			'containerIsolation', ${containerIsolationSql('runtime_machine')},
			'features', runtime_machine."runtimeCapabilities"->'features'
		)
		FROM machine runtime_machine
		WHERE runtime_machine.id = ${machineId} AND runtime_machine."runtimeCapabilities" IS NOT NULL
	)`;
}
