/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { isLocationCode } from '../../utils/location-constraint.util';

export const locationCode = z.string().refine(isLocationCode, {
	message:
		'Must name a continent (e.g. europe) or an ISO 3166-1 alpha-2 country code (e.g. DE)',
});
