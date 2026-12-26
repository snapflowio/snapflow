/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export {
	snapflowDepositRouterAbi,
	snapflowDepositRouterRuntimeCode,
	snapflowEscrowAbi,
	snapflowEscrowRuntimeCode,
} from '../generated/snapflow-escrow.abi';
export {
	type ClaimLimits,
	type DepositCaps,
	type EscrowAccount,
	type SignerGrant,
	type SignerScope,
	type Suspension,
	SuspensionReason,
	type SuspensionReasonValue,
} from './contract-types';
export { type DepositAuthorization, depositNonceOf } from './deposit';
export {
	ESCROW_DOMAIN_NAME,
	ESCROW_DOMAIN_VERSION,
	type EscrowDomain,
	escrowDomain,
} from './domain';
export {
	batchItemsGas,
	CLAIM_LIMIT_WINDOW,
	FRAUD_SUSPENSION_PERIOD,
	MAX_AUTO_TOP_UPS_PER_DAY,
	MAX_BATCH_SIZE,
	MAX_CLAIMS_FREEZE,
	MAX_RELAY_FEE,
	MAX_SIGNER_LIFETIME,
	MIN_AUTO_TOP_UP_INTERVAL,
	MIN_AUTO_TOP_UPS_PER_DAY,
	MIN_CLAIM_LIMIT,
	SECONDS_PER_HOUR,
	SIGNER_BURST_HOURS,
	USDC_UNIT,
} from './limits';
export { type ImmutableRange, runtimeCodeHash } from './runtime-code';
export { InvalidEscrowSignatureError } from './signature';
export {
	refillSignerBudget,
	type SignerAllowance,
	type SignerBudget,
	signerAvailableAt,
	signerBudgetCapacity,
	signerRemainingAt,
	signerSpendRemaining,
} from './signer-budget';
export { hashSignerProof, signerProofMessage } from './signer-proof';
export {
	type ChannelTerms,
	channelIdOf,
	hashVoucher,
	recoverVoucherSigner,
	type Voucher,
	voucherTypedData,
} from './voucher';
