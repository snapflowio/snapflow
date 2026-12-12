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

export const TEMPLATE_UNAVAILABLE_REASON = {
	IMAGE_PREPARING: 'IMAGE_PREPARING',
	PUBLIC_INGRESS_DISABLED: 'PUBLIC_INGRESS_DISABLED',
	HIDDEN: 'HIDDEN',
	EDGE_EGRESS_REQUIRED: 'EDGE_EGRESS_REQUIRED',
} as const;

export type TemplateUnavailableReason =
	(typeof TEMPLATE_UNAVAILABLE_REASON)[keyof typeof TEMPLATE_UNAVAILABLE_REASON];

export const templateUnavailableReasonSchema = contract(
	'TemplateUnavailableReason',
	z.enum(TEMPLATE_UNAVAILABLE_REASON)
);
