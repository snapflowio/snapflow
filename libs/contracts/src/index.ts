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
	type CsvOptions,
	type CsvRow,
	csvDocument,
	csvField,
} from './csv.js';
export {
	type DepositAuthorization,
	depositNonceOf,
} from './deposit.js';
export {
	ESCROW_DOMAIN_NAME,
	ESCROW_DOMAIN_VERSION,
	type EscrowDomain,
	escrowDomain,
} from './domain.js';
export type {
	ClaimLimits,
	EscrowAccount,
	HostEarnings,
	PayoutPin,
	SignerGrant,
	SignerScope,
} from './escrow-types.js';
export {
	multiSendCallOnlyAbi,
	multiSendCallOnlyAddress,
	safeL2Abi,
	safeL2Address,
	safeProxyFactoryAbi,
	safeProxyFactoryAddress,
	safeWebAuthnSignerFactoryAbi,
	safeWebAuthnSignerFactoryAddress,
} from './generated/safe.abi.js';
export {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from './generated/snapflow-escrow.abi.js';
export {
	type HostWithdrawal,
	recoverHostWithdrawalSigner,
} from './host-withdrawal.js';
export {
	BPS_DENOMINATOR,
	batchItemsGas,
	CLAIM_LIMIT_WINDOW,
	HOST_EXIT_WINDOW,
	MAX_AUTO_TOP_UPS_PER_DAY,
	MAX_BATCH_SIZE,
	MAX_BLOCK_DURATION,
	MAX_MARKUP_BPS,
	MAX_RELAY_FEE,
	MAX_SIGNER_LIFETIME,
	MIN_AUTO_TOP_UP_INTERVAL,
	MIN_AUTO_TOP_UPS_PER_DAY,
	MIN_CLAIM_LIMIT,
	platformFeeBetween,
	platformFeeOn,
	RELAYER_SETTLE_WINDOW,
	SECONDS_PER_HOUR,
	SIGNER_BURST_HOURS,
	USDC_UNIT,
} from './limits.js';
export {
	type PayoutAddress,
	recoverPayoutAddressSigner,
} from './payout-address.js';
export {
	effectivePayout,
	pendingPayoutChange,
} from './payout-pin.js';
export { REALTIME_TOPIC, type RealtimeTopic } from './realtime.js';
export {
	addOwnerCall,
	type P256PublicKey,
	PASSKEY_SIGNER_VERIFIERS,
	SAFE_OWNER_THRESHOLD,
	safeAccountAddress,
	safeSetupInitializer,
} from './safe-account.js';
export {
	decodeMultiSendTransactions,
	encodeMultiSend,
	hashSafeTransaction,
	isSafeOperation,
	type MultiSendCall,
	relayedSafeTransaction,
	SAFE_OPERATIONS,
	type SafeCall,
	SafeOperation,
	type SafeOperationCall,
	type SafeTransaction,
} from './safe-transaction.js';
export {
	refillSignerBudget,
	type SignerAllowance,
	type SignerBudget,
	signerAvailableAt,
	signerBudgetCapacity,
	signerRemainingAt,
	signerSpendRemaining,
} from './signer-budget.js';
export {
	hashSignerProof,
	signerProofMessage,
} from './signer-proof.js';
export {
	TURNSTILE_SCRIPT_LOAD_ERROR,
	TURNSTILE_SCRIPT_URL,
	TURNSTILE_UNAVAILABLE_MESSAGE,
} from './turnstile.js';
export {
	type ChannelTerms,
	channelIdOf,
	hashVoucher,
	type Voucher,
	voucherTypedData,
} from './voucher.js';
export {
	batchedSafeCall,
	feePaidSafeCall,
	safeCallBatch,
	type WalletFeeBatch,
	type WalletFeePayee,
	walletFeeBatch,
} from './wallet-fee.js';
export {
	decodeWebAuthnSignature,
	encodeWebAuthnSignature,
	safeContractSignature,
	type WebAuthnAssertion,
} from './webauthn-signature.js';
