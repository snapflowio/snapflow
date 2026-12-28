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

export const AbuseCaseAction = {
	DISABLE_PREVIEW: 'disable_preview',
	TIGHTEN_CAPS: 'tighten_caps',
	BLOCK_EGRESS: 'block_egress',
	PAUSE_SANDBOX: 'pause_sandbox',
	TERMINATE_SANDBOX: 'terminate_sandbox',
	SUSPEND_ORGANIZATION: 'suspend_organization',
	REFER: 'refer',
} as const;

export type AbuseCaseAction =
	(typeof AbuseCaseAction)[keyof typeof AbuseCaseAction];

export const abuseCaseActionSchema = contract(
	'AbuseCaseAction',
	z.enum(AbuseCaseAction)
);
