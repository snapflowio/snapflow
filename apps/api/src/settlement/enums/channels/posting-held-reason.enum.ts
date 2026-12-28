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

export const PostingHeldReason = {
	NO_PAYOUT_PIN: 'no_payout_pin',
	SANCTIONS_CASE: 'sanctions_case',
	TAX_FORM_REQUIRED: 'tax_form_required',
} as const;

export type PostingHeldReason =
	(typeof PostingHeldReason)[keyof typeof PostingHeldReason];

export const postingHeldReasonSchema = contract(
	'PostingHeldReason',
	z.enum(PostingHeldReason)
);
