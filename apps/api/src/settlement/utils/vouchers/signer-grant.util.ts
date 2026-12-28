/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import {
	type AdmissionVoucherLimit,
	VoucherLimit,
} from '../../enums/vouchers/voucher-limit.enum';

export type GrantCheck =
	| { usable: EscrowSigner; limit: null }
	| { usable: null; limit: AdmissionVoucherLimit };

export function checkGrant(grant: EscrowSigner | null, at: Date): GrantCheck {
	if (!grant) return { usable: null, limit: VoucherLimit.SIGNER_MISSING };
	if (grant.revokedAt) {
		return { usable: null, limit: VoucherLimit.SIGNER_REVOKED };
	}
	if (grant.thawEndsAt) {
		return { usable: null, limit: VoucherLimit.SIGNER_THAWING };
	}
	if (at >= grant.expiresAt) {
		return { usable: null, limit: VoucherLimit.SIGNER_EXPIRED };
	}
	return { usable: grant, limit: null };
}
