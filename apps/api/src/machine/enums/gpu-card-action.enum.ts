/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum GpuCardAction {
	RENT = 'rent',
	FINISH = 'finish',
	STOP_NOW = 'stop_now',
}

export const gpuCardActionSchema = contract(
	'GpuCardAction',
	z.enum(GpuCardAction).meta({
		description:
			'rent: offer the card again. finish: let the work on the card finish, then take no new work. stop_now: stop the interruptible work on the card and take no new work',
	})
);
