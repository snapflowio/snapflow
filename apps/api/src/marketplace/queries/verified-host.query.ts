/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TIER_REASON } from '../../verification/constants/machine-tier.constants';
import { HostVerificationStatus } from '../enums/host-verification-status.enum';
import type { SqlFragment } from './machine-eligibility.query';

export function verifiedHostProfileCondition(alias: string): SqlFragment {
	return {
		sql: `(${alias}."verificationStatus" = ? AND ${alias}."verificationExpiresAt" > now())`,
		bindings: [HostVerificationStatus.VERIFIED],
	};
}

export function verifiedHostMachineCondition(): SqlFragment {
	const profile = verifiedHostProfileCondition('verified_host');
	return {
		sql: `(EXISTS (
				SELECT 1 FROM host_profile verified_host
				WHERE verified_host."organizationId" = machine."organizationId"
					AND ${profile.sql}
			)
			AND machine."restrictedAt" IS NULL
			AND NOT (? = ANY(machine."tierReasons")))`,
		bindings: [...profile.bindings, TIER_REASON.SPOT_CHECK_FAILED],
	};
}
