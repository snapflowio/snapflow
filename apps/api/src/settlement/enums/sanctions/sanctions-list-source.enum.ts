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

export const SanctionsListSource = {
	OFAC_SDN: 'ofac_sdn',
	OFAC_CONSOLIDATED: 'ofac_consolidated',
	EU: 'eu',
	UK: 'uk',
	UN: 'un',
} as const;

export type SanctionsListSource =
	(typeof SanctionsListSource)[keyof typeof SanctionsListSource];

export const sanctionsListSourceSchema = contract(
	'SanctionsListSource',
	z.enum(SanctionsListSource)
);
