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

export const TaxFilingKind = {
	ORIGINAL: 'original',
	CORRECTION: 'correction',
	REPLACEMENT: 'replacement',
	REFERENCE_AMENDMENT: 'reference_amendment',
} as const;

export type TaxFilingKind = (typeof TaxFilingKind)[keyof typeof TaxFilingKind];

export const taxFilingKindSchema = contract(
	'TaxFilingKind',
	z.enum(TaxFilingKind).meta({
		description:
			'original: the first return filed for the year; correction: a corrected return filed with the IRS on the same form that restates the amount or recipient data, with a zero amount when the return was filed on the wrong form; replacement: the new original return filed on the right form after the return on the wrong form was corrected to zero; reference_amendment: the same return with a corrected receipt ID, nothing was filed again',
	})
);
