/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import * as z from 'zod';

export const DEFAULT_PREVIEW_PORT = '3000';

export const previewSchema = z.object({
	port: z.string().refine((value) => {
		const port = Number(value);
		return (
			Number.isInteger(port) &&
			port >= NETWORKING_INPUT_LIMITS.minimumPort &&
			port <= NETWORKING_INPUT_LIMITS.maximumPort
		);
	}, `Port must be between ${NETWORKING_INPUT_LIMITS.minimumPort} and ${NETWORKING_INPUT_LIMITS.maximumPort}`),
});
