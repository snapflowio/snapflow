/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Response } from 'express';
import { CustomHeaders } from '../../common/constants/header.constants';

const REPLAYED_HEADER_VALUE = 'true';

export function markIdempotentReplay(
	response: Response,
	replayed: boolean
): void {
	if (replayed) {
		response.setHeader(
			CustomHeaders.IDEMPOTENCY_REPLAYED.name,
			REPLAYED_HEADER_VALUE
		);
	}
}
