/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { wholeNumberText } from '#lib/utils/format.ts';

const PORT_MESSAGE = `Enter a port between ${SERVICE_PORT_LIMITS.MINIMUM_PORT} and ${SERVICE_PORT_LIMITS.MAXIMUM_PORT}`;

export function portText({ optional = false } = {}) {
	return wholeNumberText({
		minimum: SERVICE_PORT_LIMITS.MINIMUM_PORT,
		maximum: SERVICE_PORT_LIMITS.MAXIMUM_PORT,
		message: PORT_MESSAGE,
		optional,
	});
}
