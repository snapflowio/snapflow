/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { ipFamily } from '../../utils/ip-address.util';

export const ipAddress = z
	.string()
	.refine((value) => ipFamily(value) !== undefined, {
		message: 'Must be an IPv4 or IPv6 address',
	});
