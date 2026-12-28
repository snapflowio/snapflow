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

export const AutoTopUpCoverage = {
	COVERED: 'covered',
	RATE_TOO_LOW: 'rate_too_low',
} as const;

export type AutoTopUpCoverage =
	(typeof AutoTopUpCoverage)[keyof typeof AutoTopUpCoverage];

export const autoTopUpCoverageSchema = contract(
	'AutoTopUpCoverage',
	z.enum(AutoTopUpCoverage)
);
