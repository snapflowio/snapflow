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

export const TaxProfileStatus = {
	NONE: 'none',
	REQUESTED: 'requested',
	SUBMITTED: 'submitted',
	INVALID: 'invalid',
	EXPIRED: 'expired',
} as const;

export type TaxProfileStatus =
	(typeof TaxProfileStatus)[keyof typeof TaxProfileStatus];

export const taxProfileStatusSchema = contract(
	'TaxProfileStatus',
	z.enum(TaxProfileStatus).meta({
		description:
			'none: no form asked for or given; requested: Snapflow needs a form; submitted: a signed form is on file; invalid: staff rejected the form on file; expired: the W-8 on file passed its validity',
	})
);
