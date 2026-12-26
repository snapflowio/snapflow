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

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Address, getAddress, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { describe, expect, it } from 'vitest';
import {
	PAYOUTS_DOMAIN_NAME,
	PAYOUTS_DOMAIN_VERSION,
	payoutsDomain,
} from '../payouts/domain';
import {
	type HostWithdrawal,
	hashHostWithdrawal,
	hostWithdrawalTypedData,
	recoverHostWithdrawalSigner,
} from '../payouts/host-withdrawal';
import {
	LOCK_SLOTS,
	MAX_PAYOUT_CHANGE_DELAY,
	MAX_RELAY_FEE as MAX_PAYOUTS_RELAY_FEE,
	MAX_POSTINGS_PER_CALL,
	MAX_RELEASE_DELAY,
	MIN_PAYOUT_CHANGE_DELAY,
	MIN_RELEASE_DELAY,
	POSTING_LIMIT_WINDOW,
} from '../payouts/limits';
import {
	hashPayoutAddress,
	type PayoutAddress,
	payoutAddressTypedData,
	recoverPayoutAddressSigner,
} from '../payouts/payout-address';
import { type DepositAuthorization, depositNonceOf } from './deposit';
import {
	ESCROW_DOMAIN_NAME,
	ESCROW_DOMAIN_VERSION,
	escrowDomain,
} from './domain';
import {
	BATCH_ITEM_GAS,
	BATCH_ITEM_GAS_REQUIRED,
	CLAIM_LIMIT_WINDOW,
	CLAIMS_FREEZE_COOLDOWN,
	FRAUD_SUSPENSION_PERIOD,
	MAX_BATCH_SIZE,
	MAX_CLAIM_WINDOW,
	MAX_CLAIMS_FREEZE,
	MAX_RELAY_FEE,
	MAX_SIGNER_LIFETIME,
	MAX_SIGNER_THAW_PERIOD,
	MAX_WITHDRAWAL_DELAY,
	MIN_AUTO_TOP_UP_INTERVAL,
	MIN_CLAIM_LIMIT,
	MIN_CLAIM_WINDOW,
	MIN_WITHDRAWAL_DELAY,
	SIGNER_BURST_HOURS,
} from './limits';
import { InvalidEscrowSignatureError } from './signature';
import {
	hashSignerProof,
	recoverSignerProofSigner,
	signerProofMessage,
} from './signer-proof';
import {
	channelIdOf,
	hashVoucher,
	recoverVoucherSigner,
	type Voucher,
	voucherTypedData,
} from './voucher';

const VECTORS_PATH = '../../../../apps/contracts/test/vectors/vouchers.json';

type Decimal<Value> = {
	[Field in keyof Value]: Value[Field] extends bigint | number
		? string
		: Value[Field];
};
type Named = { name: string };
type Signed = { digest: Hex; signature: Hex };

type DomainHeader = {
	chainId: number;
	verifyingContract: Address;
	domainName: string;
	domainVersion: string;
	limits: Record<string, string>;
};

type PayoutsVectors = DomainHeader & {
	host: Address;
	hostKey: Hex;
	hostWithdrawals: (Named & Decimal<HostWithdrawal> & Signed)[];
	payoutAddresses: (Named & Decimal<PayoutAddress> & Signed)[];
};

type VectorFile = DomainHeader & {
	depositRouter: Address;
	signer: Address;
	signerKey: Hex;
	vouchers: (Named & Decimal<Voucher> & Signed & { channelId: Hex })[];
	signerProofs: (Named & { customer: Address; deadline: string } & Signed)[];
	depositNonces: (Named & Decimal<DepositAuthorization> & { nonce: Hex })[];
	invalidVoucherSignatures: (Named & { voucher: string; signature: Hex })[];
	payouts: PayoutsVectors;
};

const vectors: VectorFile = JSON.parse(
	readFileSync(fileURLToPath(new URL(VECTORS_PATH, import.meta.url)), 'utf8')
);

const domain = escrowDomain(vectors.chainId, vectors.verifyingContract);
const payoutsVectors = vectors.payouts;
const payouts = payoutsDomain(
	payoutsVectors.chainId,
	payoutsVectors.verifyingContract
);
const signerAccount = privateKeyToAccount(vectors.signerKey);
const hostAccount = privateKeyToAccount(payoutsVectors.hostKey);

function toVoucher(entry: Decimal<Voucher>): Voucher {
	return {
		customer: getAddress(entry.customer),
		salt: entry.salt,
		cumulativeAmount: BigInt(entry.cumulativeAmount),
		timestamp: BigInt(entry.timestamp),
		metadata: entry.metadata,
	};
}

function toHostWithdrawal(entry: Decimal<HostWithdrawal>): HostWithdrawal {
	return {
		host: getAddress(entry.host),
		relayer: getAddress(entry.relayer),
		relayFee: BigInt(entry.relayFee),
		nonce: BigInt(entry.nonce),
		deadline: BigInt(entry.deadline),
	};
}

function toPayoutAddress(entry: Decimal<PayoutAddress>): PayoutAddress {
	return {
		host: getAddress(entry.host),
		payout: getAddress(entry.payout),
		nonce: BigInt(entry.nonce),
		deadline: BigInt(entry.deadline),
	};
}

function toDepositAuthorization(
	entry: Decimal<DepositAuthorization>
): DepositAuthorization {
	return {
		payer: getAddress(entry.payer),
		customer: getAddress(entry.customer),
		relayer: getAddress(entry.relayer),
		amount: BigInt(entry.amount),
		relayFee: BigInt(entry.relayFee),
		validAfter: BigInt(entry.validAfter),
		validBefore: BigInt(entry.validBefore),
		salt: entry.salt,
	};
}

async function recoversVoucherSigner(
	voucher: Voucher,
	signature: Hex
): Promise<boolean> {
	try {
		const recovered = await recoverVoucherSigner(domain, voucher, signature);
		return recovered === getAddress(vectors.signer);
	} catch (error) {
		if (error instanceof InvalidEscrowSignatureError) {
			return false;
		}
		throw error;
	}
}

describe('header', () => {
	it('matches the contract domain', () => {
		expect(ESCROW_DOMAIN_NAME).toBe(vectors.domainName);
		expect(ESCROW_DOMAIN_VERSION).toBe(vectors.domainVersion);
	});

	it('matches the payouts domain', () => {
		expect(PAYOUTS_DOMAIN_NAME).toBe(payoutsVectors.domainName);
		expect(PAYOUTS_DOMAIN_VERSION).toBe(payoutsVectors.domainVersion);
	});
});

function expectMirrored(
	mirrored: Record<string, bigint>,
	limits: Record<string, string>
) {
	it('mirrors every contract limit', () => {
		expect(Object.keys(mirrored).sort()).toEqual(Object.keys(limits).sort());
	});

	it.each(Object.entries(mirrored))('%s', (name, value) => {
		expect(value).toBe(BigInt(limits[name] ?? Number.NaN));
	});
}

describe('limits', () => {
	const mirrored: Record<string, bigint> = {
		minWithdrawalDelay: MIN_WITHDRAWAL_DELAY,
		maxWithdrawalDelay: MAX_WITHDRAWAL_DELAY,
		minClaimWindow: MIN_CLAIM_WINDOW,
		maxClaimWindow: MAX_CLAIM_WINDOW,
		maxSignerThawPeriod: MAX_SIGNER_THAW_PERIOD,
		maxSignerLifetime: MAX_SIGNER_LIFETIME,
		claimLimitWindow: CLAIM_LIMIT_WINDOW,
		minClaimLimit: MIN_CLAIM_LIMIT,
		signerBurstHours: SIGNER_BURST_HOURS,
		maxRelayFee: MAX_RELAY_FEE,
		minAutoTopUpInterval: BigInt(MIN_AUTO_TOP_UP_INTERVAL),
		fraudSuspensionPeriod: FRAUD_SUSPENSION_PERIOD,
		maxClaimsFreeze: BigInt(MAX_CLAIMS_FREEZE),
		claimsFreezeCooldown: BigInt(CLAIMS_FREEZE_COOLDOWN),
		maxBatchSize: BigInt(MAX_BATCH_SIZE),
		batchItemGas: BATCH_ITEM_GAS,
		batchItemGasRequired: BATCH_ITEM_GAS_REQUIRED,
	};

	expectMirrored(mirrored, vectors.limits);
});

describe('payouts limits', () => {
	const mirrored: Record<string, bigint> = {
		minReleaseDelay: MIN_RELEASE_DELAY,
		maxReleaseDelay: MAX_RELEASE_DELAY,
		minPayoutChangeDelay: MIN_PAYOUT_CHANGE_DELAY,
		maxPayoutChangeDelay: MAX_PAYOUT_CHANGE_DELAY,
		postingLimitWindow: POSTING_LIMIT_WINDOW,
		maxPostingsPerCall: BigInt(MAX_POSTINGS_PER_CALL),
		lockSlots: BigInt(LOCK_SLOTS),
		maxRelayFee: MAX_PAYOUTS_RELAY_FEE,
	};

	expectMirrored(mirrored, payoutsVectors.limits);
});

describe('vouchers', () => {
	it.each(vectors.vouchers)('$name', async (entry) => {
		const voucher = toVoucher(entry);
		expect(hashVoucher(domain, voucher)).toBe(entry.digest);
		expect(channelIdOf(domain, voucher)).toBe(entry.channelId);
		await expect(
			recoverVoucherSigner(domain, voucher, entry.signature)
		).resolves.toBe(getAddress(vectors.signer));
		await expect(
			signerAccount.signTypedData(voucherTypedData(domain, voucher))
		).resolves.toBe(entry.signature);
	});
});

describe('signer proofs', () => {
	it.each(vectors.signerProofs)('$name', async (entry) => {
		const deadline = BigInt(entry.deadline);
		const customer = getAddress(entry.customer);
		expect(hashSignerProof(domain, deadline, customer)).toBe(entry.digest);
		await expect(
			recoverSignerProofSigner(domain, deadline, customer, entry.signature)
		).resolves.toBe(getAddress(vectors.signer));
		await expect(
			signerAccount.signMessage({
				message: signerProofMessage(domain, deadline, customer),
			})
		).resolves.toBe(entry.signature);
	});
});

describe('host withdrawals', () => {
	it.each(payoutsVectors.hostWithdrawals)('$name', async (entry) => {
		const withdrawal = toHostWithdrawal(entry);
		expect(hashHostWithdrawal(payouts, withdrawal)).toBe(entry.digest);
		await expect(
			recoverHostWithdrawalSigner(payouts, withdrawal, entry.signature)
		).resolves.toBe(getAddress(payoutsVectors.host));
		await expect(
			hostAccount.signTypedData(hostWithdrawalTypedData(payouts, withdrawal))
		).resolves.toBe(entry.signature);
	});
});

describe('payout addresses', () => {
	it.each(payoutsVectors.payoutAddresses)('$name', async (entry) => {
		const change = toPayoutAddress(entry);
		expect(hashPayoutAddress(payouts, change)).toBe(entry.digest);
		await expect(
			recoverPayoutAddressSigner(payouts, change, entry.signature)
		).resolves.toBe(getAddress(payoutsVectors.host));
		await expect(
			hostAccount.signTypedData(payoutAddressTypedData(payouts, change))
		).resolves.toBe(entry.signature);
	});
});

describe('deposit nonces', () => {
	it.each(vectors.depositNonces)('$name', (entry) => {
		expect(
			depositNonceOf(
				vectors.chainId,
				vectors.depositRouter,
				toDepositAuthorization(entry)
			)
		).toBe(entry.nonce);
	});
});

describe('invalid voucher signatures', () => {
	it.each(vectors.invalidVoucherSignatures)('rejects $name', async (entry) => {
		const signed = vectors.vouchers[Number(entry.voucher)];
		expect(signed).toBeDefined();
		if (signed === undefined) {
			return;
		}
		await expect(
			recoversVoucherSigner(toVoucher(signed), entry.signature)
		).resolves.toBe(false);
	});
});
