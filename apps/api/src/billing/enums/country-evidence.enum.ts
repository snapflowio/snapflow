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

export const CountryEvidence = {
	CONFIRMED: 'confirmed',
	CONFLICTING: 'conflicting',
	SINGLE: 'single',
} as const;

export type CountryEvidence =
	(typeof CountryEvidence)[keyof typeof CountryEvidence];

export const countryEvidenceSchema = contract(
	'CountryEvidence',
	z.enum(CountryEvidence).meta({
		description:
			'confirmed: the declared billing country and the country of the IP address at declaration agree; conflicting: they differ, so VAT is charged when either country charges it and both countries are screened; single: the IP address could not be located, the declared country stands alone',
	})
);
