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
	compatibilityFallbackHandlerAddress,
	multiSendCallOnlyAbi,
	multiSendCallOnlyAddress,
	safeL2Abi,
	safeL2Address,
	safeProxyFactoryAbi,
	safeProxyFactoryAddress,
	safeWebAuthnSignerFactoryAbi,
	safeWebAuthnSignerFactoryAddress,
} from '../generated/safe.abi';
export {
	addOwnerCall,
	type P256PublicKey,
	PASSKEY_SIGNER_VERIFIERS,
	SAFE_OWNER_THRESHOLD,
	safeAccountAddress,
	safeSetupInitializer,
} from './account';
export { encodeOwnerSafeExecution, encodeSafeExecution } from './execution';
export {
	batchedSafeCall,
	decodeMultiSendTransactions,
	encodeMultiSend,
	safeCallBatch,
} from './multi-send';
export {
	type BatchedCall,
	hashSafeTransaction,
	isSafeOperation,
	relayedSafeTransaction,
	SAFE_OPERATIONS,
	type SafeCall,
	SafeOperation,
	type SafeOperationCall,
	type SafeTransaction,
} from './transaction';
export {
	feePaidSafeCall,
	type WalletFeeBatch,
	type WalletFeePayee,
	walletFeeBatch,
} from './wallet-fee';
export {
	decodeWebAuthnSignature,
	encodeWebAuthnSignature,
	safeContractSignature,
	type WebAuthnAssertion,
} from './webauthn-signature';
