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

export const TaxFilingStatus = {
	NONE: 'none',
	READY: 'ready',
	FILED: 'filed',
	CORRECTED: 'corrected',
} as const;

export type TaxFilingStatus =
	(typeof TaxFilingStatus)[keyof typeof TaxFilingStatus];

export const taxFilingStatusSchema = contract(
	'TaxFilingStatus',
	z.enum(TaxFilingStatus).meta({
		description:
			'none: nothing to file; ready: reportable and waiting to be filed; filed: filed with the IRS; corrected: a corrected return was filed',
	})
);
