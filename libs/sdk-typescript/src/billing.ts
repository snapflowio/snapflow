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
	type GetBillingLineItemResponses,
	type GetBillingReceiptResponses,
	type GetSandboxBillingSummaryResponses,
	getBillingLineItem,
	getBillingReceipt,
	getSandboxBillingSummary,
	type ListBillingReceiptsResponses,
	listBillingReceipts,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import type { ResponseBody } from './utils/http.js';

export type BillingReceiptSummary =
	ResponseBody<ListBillingReceiptsResponses>[number];

export type BillingReceipt = ResponseBody<GetBillingReceiptResponses>;

export type SandboxBillingSummary =
	ResponseBody<GetSandboxBillingSummaryResponses>;

export type BillingLineItem = ResponseBody<GetBillingLineItemResponses>;

export class BillingService {
	constructor(private readonly client: Client) {}

	async listReceipts(): Promise<BillingReceiptSummary[]> {
		const response = await listBillingReceipts({ client: this.client });
		return response.data;
	}

	async getReceipt(receiptId: string): Promise<BillingReceipt> {
		const response = await getBillingReceipt({
			client: this.client,
			path: { receiptId },
		});
		return response.data;
	}

	async sandboxSummary(sandboxId: string): Promise<SandboxBillingSummary> {
		const response = await getSandboxBillingSummary({
			client: this.client,
			path: { sandboxId },
		});
		return response.data;
	}

	async getLineItem(lineItemId: string): Promise<BillingLineItem> {
		const response = await getBillingLineItem({
			client: this.client,
			path: { lineItemId },
		});
		return response.data;
	}
}
