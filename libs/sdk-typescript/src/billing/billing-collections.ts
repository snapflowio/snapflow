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
	getBillingProfile,
	type IssueBillingReceipt,
	issueBillingReceipt,
	listBillingReceipts,
	listBillingStatements,
	listBillingTaxEvidence,
	type UpdateBillingProfile,
	updateBillingProfile,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';

export class BillingStatements extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listBillingStatements, {}, options);
	}
}

export class BillingReceipts extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listBillingReceipts, {}, options);
	}

	create(body: IssueBillingReceipt, options?: RequestOptions) {
		return this.request(issueBillingReceipt, { body }, options);
	}
}

export class BillingProfile extends ApiResource {
	get(options?: RequestOptions) {
		return this.request(getBillingProfile, {}, options);
	}

	history(options?: RequestOptions) {
		return this.request(listBillingTaxEvidence, {}, options);
	}

	update(body: UpdateBillingProfile, options?: RequestOptions) {
		return this.request(updateBillingProfile, { body }, options);
	}
}
