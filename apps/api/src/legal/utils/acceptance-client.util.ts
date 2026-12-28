/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Request } from 'express';
import {
	CLIENT_IP_HEADER,
	USER_AGENT_HEADER,
} from '../../common/constants/client-ip.constants';
import type { AcceptanceClient } from '../services/legal-acceptance.service';

export function acceptanceClient(request: Request): AcceptanceClient {
	return {
		ipAddress: request.get(CLIENT_IP_HEADER) ?? null,
		userAgent: request.get(USER_AGENT_HEADER) ?? null,
	};
}
