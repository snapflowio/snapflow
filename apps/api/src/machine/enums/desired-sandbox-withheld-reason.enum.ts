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

export enum DesiredSandboxWithheldReason {
	PLACEMENT_MISSING = 'placement_missing',
	SPEC_MISSING = 'spec_missing',
	SPEC_DIGEST_MISMATCH = 'spec_digest_mismatch',
	CONTRACT_VIOLATION = 'contract_violation',
}

export const desiredSandboxWithheldReasonSchema = contract(
	'DesiredSandboxWithheldReason',
	z.enum(DesiredSandboxWithheldReason).meta({
		description:
			'Why the control plane could not deliver a sandbox intent; the machine keeps the sandbox as it is',
	})
);
