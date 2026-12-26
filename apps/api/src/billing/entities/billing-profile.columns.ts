/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { COUNTRY_CODE_LENGTH } from '@snapflow/schemas/billing/constants/billing-profile.constants';

export const boundedTextColumn = (fieldName: string, maxLength: number) =>
	({
		type: 'string',
		columnType: `varchar(${maxLength})`,
		fieldName,
	}) as const;

export const countryColumn = (fieldName: string) =>
	({
		type: 'string',
		columnType: `char(${COUNTRY_CODE_LENGTH})`,
		fieldName,
	}) as const;

export const optionalTextColumn = (fieldName: string, maxLength: number) =>
	({ ...boundedTextColumn(fieldName, maxLength), nullable: true }) as const;
