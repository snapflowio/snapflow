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

export const InformationReturn = {
	NONE: 'none',
	NEC: 'nec',
	MISC: 'misc',
} as const;

export type InformationReturn =
	(typeof InformationReturn)[keyof typeof InformationReturn];

export const informationReturnSchema = contract(
	'InformationReturn',
	z.enum(InformationReturn).meta({
		description:
			'The information return filed for the year: none, Form 1099-NEC or Form 1099-MISC',
	})
);
