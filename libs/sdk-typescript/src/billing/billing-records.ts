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
	type DownloadBillingReceiptData,
	downloadBillingReceipt,
	getBillingLineItem,
	getBillingReceipt,
	getBillingStatement,
} from '@snapflow/api-client';
import type { RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class BillingStatement extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getBillingStatement,
			{ path: { month: this.id } },
			options
		);
	}
}

export class BillingLineItem extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getBillingLineItem,
			{ path: { lineItemId: this.id } },
			options
		);
	}
}

export class BillingReceipt extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getBillingReceipt,
			{ path: { receiptId: this.id } },
			options
		);
	}

	download(
		format: DownloadBillingReceiptData['path']['format'],
		options?: RequestOptions
	) {
		return this.request(
			downloadBillingReceipt,
			{ path: { receiptId: this.id, format } },
			options
		);
	}
}
