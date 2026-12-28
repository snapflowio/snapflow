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
	type ExportBillingUsageData,
	exportBillingUsage,
	type GetBillingMonthlySpendData,
	type GetBillingProjectUsageData,
	getBillingBudget,
	getBillingConfig,
	getBillingMonthlySpend,
	getBillingOverview,
	getBillingProjectUsage,
	type ListBillingSandboxUsageData,
	type ListBillingUsageData,
	listBillingSandboxUsage,
	listBillingUsage,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import {
	BillingProfile,
	BillingReceipts,
	BillingStatements,
} from './billing-collections';
import {
	BillingLineItem,
	BillingReceipt,
	BillingStatement,
} from './billing-records';

export class Billing extends ApiResource {
	readonly statements: BillingStatements;
	readonly receipts: BillingReceipts;
	readonly profile: BillingProfile;

	constructor(context: ApiContext) {
		super(context);
		this.statements = new BillingStatements(context);
		this.receipts = new BillingReceipts(context);
		this.profile = new BillingProfile(context);
	}

	overview(options?: RequestOptions) {
		return this.request(getBillingOverview, {}, options);
	}

	config(options?: RequestOptions) {
		return this.request(getBillingConfig, {}, options);
	}

	budget(options?: RequestOptions) {
		return this.request(getBillingBudget, {}, options);
	}

	monthlySpend(
		query: QueryOf<GetBillingMonthlySpendData> = {},
		options?: RequestOptions
	) {
		return this.request(getBillingMonthlySpend, { query }, options);
	}

	statement(month: string): BillingStatement {
		return new BillingStatement(this.context, month);
	}

	usage(
		query: ListQueryOf<ListBillingUsageData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listBillingUsage, { query: { ...query, cursor } }, options)
		);
	}

	exportUsage(
		query: QueryOf<ExportBillingUsageData> = {},
		options?: RequestOptions
	) {
		return this.request(exportBillingUsage, { query }, options);
	}

	lineItem(lineItemId: string): BillingLineItem {
		return new BillingLineItem(this.context, lineItemId);
	}

	projectUsage(
		query: QueryOf<GetBillingProjectUsageData> = {},
		options?: RequestOptions
	) {
		return this.request(getBillingProjectUsage, { query }, options);
	}

	sandboxUsage(
		query: ListQueryOf<ListBillingSandboxUsageData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listBillingSandboxUsage,
				{ query: { ...query, cursor } },
				options
			)
		);
	}

	receipt(receiptId: string): BillingReceipt {
		return new BillingReceipt(this.context, receiptId);
	}
}
