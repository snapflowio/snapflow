/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address, Hex } from 'viem';
import type { VoucherLimit } from '../enums/vouchers/voucher-limit.enum';

export interface VoucherEvidence {
	chargedMicroUsd: string;
	availableMicroUsd: string;
	outstandingMicroUsd: string;
	signerRemainingMicroUsd: string | null;
	limitedBy: VoucherLimit | null;
	receiptHeads: Hex[];
}

interface SignerProofEvidence {
	customerAddress: Address;
	proofDeadline: string;
}

export type SignatureEvidence = VoucherEvidence | SignerProofEvidence;
