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

export const OfacReportKind = {
	BLOCKED_INITIAL: 'blocked_initial',
	BLOCKED_ANNUAL: 'blocked_annual',
	UNBLOCKING: 'unblocking',
	REJECTED: 'rejected',
	INFORMATION_LETTER: 'information_letter',
} as const;

export type OfacReportKind =
	(typeof OfacReportKind)[keyof typeof OfacReportKind];

export const ofacReportKindSchema = contract(
	'OfacReportKind',
	z.enum(OfacReportKind)
);
