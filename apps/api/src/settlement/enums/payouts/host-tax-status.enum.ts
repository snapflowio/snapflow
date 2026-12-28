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

export const HostTaxStatus = {
	NOT_REQUIRED: 'not_required',
	FORM_REQUIRED: 'form_required',
} as const;

export type HostTaxStatus = (typeof HostTaxStatus)[keyof typeof HostTaxStatus];

export const hostTaxStatusSchema = contract(
	'HostTaxStatus',
	z.enum(HostTaxStatus)
);
