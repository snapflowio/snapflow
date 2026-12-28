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

import { readFile } from 'node:fs/promises';
import {
	getCompatibilityFallbackHandlerDeployment,
	getMultiSendCallOnlyDeployment,
	getProxyFactoryDeployment,
	getSafeL2SingletonDeployment,
	type SingletonDeployment,
} from '@safe-global/safe-deployments';
import {
	type Deployment,
	getDaimoP256VerifierDeployment,
	getSafeWebAuthnSignerFactoryDeployment,
} from '@safe-global/safe-modules-deployments';
import { defineConfig, type Plugin } from '@wagmi/cli';
import { foundry } from '@wagmi/cli/plugins';
import { type Abi, type Address, getAddress, type Hex } from 'viem';
import {
	type ImmutableRange,
	runtimeCodeHash,
} from './src/escrow/runtime-code';

const SAFE_VERSION = '1.4.1';
const PASSKEY_MODULE_VERSION = '0.2.1';
const BASE_CHAIN_ID = '8453';
const FOUNDRY_OUT = '../../dist/apps/contracts/out';
const ESCROW_ARTIFACT = `${FOUNDRY_OUT}/SnapflowEscrow.sol/SnapflowEscrow.json`;
const DEPOSIT_ROUTER_ARTIFACT = `${FOUNDRY_OUT}/SnapflowDepositRouter.sol/SnapflowDepositRouter.json`;
const SUPPLIER_PAYOUTS_ARTIFACT = `${FOUNDRY_OUT}/SnapflowSupplierPayouts.sol/SnapflowSupplierPayouts.json`;

type FoundryArtifact = {
	deployedBytecode: {
		object: Hex;
		immutableReferences?: Record<string, ImmutableRange[]>;
	};
};

function safeContract(
	name: string,
	deployment: SingletonDeployment | Deployment | undefined
): { name: string; abi: Abi; address: Address } {
	const address = deployment?.networkAddresses[BASE_CHAIN_ID];
	if (!deployment || !address) {
		throw new Error(`Safe's registry has no ${name} deployment on Base`);
	}
	return { name, abi: deployment.abi, address: getAddress(address) };
}

function runtimeCode(name: string, artifactPath: string): Plugin {
	return {
		name: `${name} runtime code`,
		async run() {
			const artifact: FoundryArtifact = JSON.parse(
				await readFile(artifactPath, 'utf8')
			);
			const { object, immutableReferences = {} } = artifact.deployedBytecode;
			const immutableRanges = Object.values(immutableReferences)
				.flat()
				.map(({ start, length }) => ({ start, length }))
				.sort((left, right) => left.start - right.start);
			const fingerprint = {
				hash: runtimeCodeHash(object, immutableRanges),
				immutableRanges,
			};
			return {
				content: `export const ${name}RuntimeCode = ${JSON.stringify(fingerprint, null, 2)} as const`,
			};
		},
	};
}

const safeFilter = { version: SAFE_VERSION, released: true };
const passkeyFilter = { version: PASSKEY_MODULE_VERSION, released: true };

export default defineConfig([
	{
		out: 'src/generated/safe.abi.ts',
		contracts: [
			safeContract('SafeL2', getSafeL2SingletonDeployment(safeFilter)),
			safeContract('SafeProxyFactory', getProxyFactoryDeployment(safeFilter)),
			safeContract(
				'CompatibilityFallbackHandler',
				getCompatibilityFallbackHandlerDeployment(safeFilter)
			),
			safeContract(
				'MultiSendCallOnly',
				getMultiSendCallOnlyDeployment(safeFilter)
			),
			safeContract(
				'SafeWebAuthnSignerFactory',
				getSafeWebAuthnSignerFactoryDeployment(passkeyFilter)
			),
			safeContract(
				'DaimoP256Verifier',
				getDaimoP256VerifierDeployment(passkeyFilter)
			),
		],
	},
	{
		out: 'src/generated/snapflow-escrow.abi.ts',
		plugins: [
			foundry({
				project: '../../apps/contracts',
				include: ['SnapflowEscrow.json', 'SnapflowDepositRouter.json'],
				forge: { build: false, rebuild: false },
			}),
			runtimeCode('snapflowEscrow', ESCROW_ARTIFACT),
			runtimeCode('snapflowDepositRouter', DEPOSIT_ROUTER_ARTIFACT),
		],
	},
	{
		out: 'src/generated/snapflow-supplier-payouts.abi.ts',
		plugins: [
			foundry({
				project: '../../apps/contracts',
				include: ['SnapflowSupplierPayouts.json'],
				forge: { build: false, rebuild: false },
			}),
			runtimeCode('snapflowSupplierPayouts', SUPPLIER_PAYOUTS_ARTIFACT),
		],
	},
]);
