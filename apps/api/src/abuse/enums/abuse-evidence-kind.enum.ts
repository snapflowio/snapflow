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

export const AbuseEvidenceKind = {
	SANDBOX_SNAPSHOT: 'sandbox_snapshot',
	CONNECTION_RECORDS: 'connection_records',
	PREVIEW_CAPTURE: 'preview_capture',
} as const;

export type AbuseEvidenceKind =
	(typeof AbuseEvidenceKind)[keyof typeof AbuseEvidenceKind];

export const abuseEvidenceKindSchema = contract(
	'AbuseEvidenceKind',
	z.enum(AbuseEvidenceKind)
);
