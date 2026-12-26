/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	downloadConsumptionTaxReport,
	fileConsumptionTaxReturn,
	type RecordConsumptionTaxRemittance,
	type ReverseConsumptionTaxRemittance,
	recordConsumptionTaxRemittance,
	reverseConsumptionTaxRemittance,
} from '@snapflow/api-client';
import {
	adminGetSettlementMarginQueryKey,
	getConsumptionTaxReportOptions,
	getConsumptionTaxReportQueryKey,
	listConsumptionTaxRemittancesOptions,
	listConsumptionTaxRemittancesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { downloadFetch } from '#lib/api/client/api-client.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { attachmentFilename } from '#lib/utils/download-file.ts';

export interface RecordVatPaymentInput {
	quarter: string;
	body: RecordConsumptionTaxRemittance;
}

export interface ReverseVatPaymentInput {
	quarter: string;
	remittanceId: string;
	body: ReverseConsumptionTaxRemittance;
}

const NO_QUARTER = '';
const RETURN_FILENAME_PREFIX = 'vat-return-';
const CSV_EXTENSION = '.csv';

const VAT_QUARTER_KEYS = [
	operationQueryKey(
		listConsumptionTaxRemittancesQueryKey({ path: { quarter: NO_QUARTER } })
	),
	operationQueryKey(
		getConsumptionTaxReportQueryKey({ path: { quarter: NO_QUARTER } })
	),
	operationQueryKey(adminGetSettlementMarginQueryKey()),
];

export function adminVatQuarterQueryOptions(quarter: string) {
	return listConsumptionTaxRemittancesOptions({ path: { quarter } });
}

export function adminVatReturnQueryOptions(quarter: string) {
	return getConsumptionTaxReportOptions({ path: { quarter } });
}

export function downloadVatReturnMutationOptions() {
	return mutationOptions({
		mutationFn: async (quarter: string) => {
			const { data, response } = await downloadConsumptionTaxReport({
				path: { quarter },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(
					response,
					`${RETURN_FILENAME_PREFIX}${quarter}${CSV_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to download the VAT return' },
	});
}

export function fileVatReturnMutationOptions() {
	return mutationOptions({
		mutationFn: async (quarter: string) =>
			(await fileConsumptionTaxReturn({ path: { quarter } })).data,
		meta: {
			success: 'VAT return marked as filed',
			failure: 'Failed to mark the VAT return as filed',
			invalidates: VAT_QUARTER_KEYS,
		},
	});
}

export function recordVatPaymentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ quarter, body }: RecordVatPaymentInput) =>
			(await recordConsumptionTaxRemittance({ path: { quarter }, body })).data,
		meta: {
			success: 'VAT payment recorded',
			failure: 'Failed to record the VAT payment',
			invalidates: VAT_QUARTER_KEYS,
		},
	});
}

export function reverseVatPaymentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			quarter,
			remittanceId,
			body,
		}: ReverseVatPaymentInput) =>
			(
				await reverseConsumptionTaxRemittance({
					path: { quarter, remittanceId },
					body,
				})
			).data,
		meta: {
			success: 'VAT payment reversed',
			failure: 'Failed to reverse the VAT payment',
			invalidates: VAT_QUARTER_KEYS,
		},
	});
}
