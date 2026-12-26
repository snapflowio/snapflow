/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_CONFLICTS } from '../../exceptions/service-conflict.exception';

export function assertEnvUnchanged(
	stored: string,
	expected: string | undefined
): void {
	if (expected !== undefined && expected !== stored) {
		throw SERVICE_CONFLICTS.envChanged();
	}
}
