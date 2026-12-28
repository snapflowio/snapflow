/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { FIRST_TAX_YEAR } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import * as z from 'zod';
import { LAST_TAX_YEAR } from '../../constants/tax.constants';

export const taxYear = z.coerce
	.number()
	.int()
	.min(FIRST_TAX_YEAR)
	.max(LAST_TAX_YEAR)
	.meta({ description: 'Calendar year' });
