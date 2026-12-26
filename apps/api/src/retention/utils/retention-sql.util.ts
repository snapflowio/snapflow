/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IP_TRUNCATION } from '../constants/data-retention.constants';

export const olderThanDays = (column: string): string =>
	`${column} < transaction_timestamp() - (? * interval '1 day')`;

export const truncatedIpAddress = (column: string): string =>
	`CASE WHEN pg_input_is_valid(${column}, 'inet')
		THEN host(network(set_masklen(${column}::inet,
			CASE family(${column}::inet)
				WHEN ${IP_TRUNCATION.IPV4_FAMILY} THEN ${IP_TRUNCATION.IPV4_PREFIX_LENGTH}
				ELSE ${IP_TRUNCATION.IPV6_PREFIX_LENGTH}
			END)))
	END`;
