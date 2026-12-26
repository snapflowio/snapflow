/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const customerTypeSchema = contract(
	'CustomerType',
	z.enum(CustomerType).meta({
		description:
			'consumer: personal use; business: use for a trade, business or profession',
	})
);
