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

export const CUSTOM_DOMAIN_STATE = {
	PENDING: 'pending',
	VALIDATING: 'validating',
	ACTIVE: 'active',
	FAILED: 'failed',
	DELETING: 'deleting',
} as const;
export type CustomDomainState =
	(typeof CUSTOM_DOMAIN_STATE)[keyof typeof CUSTOM_DOMAIN_STATE];

export const customDomainStateSchema = contract(
	'CustomDomainState',
	z.enum(CUSTOM_DOMAIN_STATE)
);
