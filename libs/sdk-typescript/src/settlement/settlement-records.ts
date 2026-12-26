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

import {
	getEscrowDepositStatus,
	type UpdateAutoTopUp,
	updateAutoTopUp,
} from '@snapflow/api-client';
import type { Address, Hash } from 'viem';
import {
	type ApiContext,
	ApiResource,
	type RequestOptions,
} from '../core/api-resource';

export class EscrowDeposit extends ApiResource {
	constructor(
		context: ApiContext,
		readonly transactionHash: Hash
	) {
		super(context);
	}

	public status(options?: RequestOptions) {
		return this.request(
			getEscrowDepositStatus,
			{ path: { transactionHash: this.transactionHash } },
			options
		);
	}
}

export class AutoTopUp extends ApiResource {
	constructor(
		context: ApiContext,
		readonly payerAddress: Address
	) {
		super(context);
	}

	public update(settings: UpdateAutoTopUp, options?: RequestOptions) {
		return this.request(
			updateAutoTopUp,
			{ path: { payerAddress: this.payerAddress }, body: settings },
			options
		);
	}
}
