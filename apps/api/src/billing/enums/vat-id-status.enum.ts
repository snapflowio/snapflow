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

export const VatIdStatus = {
	NOT_APPLICABLE: 'not_applicable',
	VALID: 'valid',
	PENDING: 'pending',
	REJECTED: 'rejected',
} as const;

export type VatIdStatus = (typeof VatIdStatus)[keyof typeof VatIdStatus];

export const vatIdStatusSchema = contract(
	'VatIdStatus',
	z.enum(VatIdStatus).meta({
		description:
			'not_applicable: no EU or UK VAT number to check (a consumer, a business outside the EU and the UK, or no number); valid: VIES (EU) or HMRC (UK) confirmed the number and the business is reverse charged, the number is checked again every 90 days; pending: the register was unavailable, Snapflow retries and charges VAT until it confirms the number; rejected: the register does not know the saved number any more, VAT is charged until the billing details are saved again with a valid number',
	})
);
