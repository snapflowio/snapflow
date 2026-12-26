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
	type CreatePriceCard,
	createMachinePriceCard,
	getHostMachine,
	getMachineMarket,
	getMachineVerification,
	type HostMachineListing,
	type ListMachinePriceCardsData,
	listMachinePriceCards,
	requestMachineBenchmark,
	type UpdateMachineListing,
	updateMachineListing,
} from '@snapflow/api-client';
import {
	idempotencyHeaders,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';
import { ifMatchHeaders } from '../utils/http';

export class HostMachine extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getHostMachine,
			{ path: { machineId: this.id } },
			options
		);
	}

	updateListing(
		current: Pick<HostMachineListing, 'version'>,
		body: UpdateMachineListing,
		options?: RequestOptions
	) {
		return this.request(
			updateMachineListing,
			{
				path: { machineId: this.id },
				headers: ifMatchHeaders(current.version),
				body,
			},
			options
		);
	}

	market(options?: RequestOptions) {
		return this.request(
			getMachineMarket,
			{ path: { machineId: this.id } },
			options
		);
	}

	verification(options?: RequestOptions) {
		return this.request(
			getMachineVerification,
			{ path: { machineId: this.id } },
			options
		);
	}

	requestBenchmark(options?: RequestOptions) {
		return this.request(
			requestMachineBenchmark,
			{ path: { machineId: this.id } },
			options
		);
	}

	priceCards(
		query: ListQueryOf<ListMachinePriceCardsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listMachinePriceCards,
				{ path: { machineId: this.id }, query: { ...query, cursor } },
				options
			)
		);
	}

	createPriceCard(body: CreatePriceCard, options?: RequestOptions) {
		return this.request(
			createMachinePriceCard,
			{
				path: { machineId: this.id },
				headers: idempotencyHeaders(options),
				body,
			},
			options
		);
	}
}
