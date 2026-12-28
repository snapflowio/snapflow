/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	downloadHostTaxForm,
	downloadHostTaxRecipientCopy,
	type HostTaxProfileSubmission,
	submitHostTaxProfile,
} from '@snapflow/api-client';
import {
	getHostTaxProfileOptions,
	getHostTaxProfileQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { downloadFetch } from '#lib/api/client/api-client.ts';
import { attachmentFilename } from '#lib/utils/download-file.ts';

const SIGNED_FORM_FILENAME = 'snapflow-tax-form.pdf';
const RECIPIENT_COPY_FILENAME_PREFIX = 'snapflow-1099-';
const PDF_EXTENSION = '.pdf';

export function hostTaxProfileQueryOptions() {
	return getHostTaxProfileOptions();
}

export function submitHostTaxProfileMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: HostTaxProfileSubmission) =>
			(await submitHostTaxProfile({ body })).data,
		onSuccess: (profile, _body, _result, context) => {
			context.client.setQueryData(getHostTaxProfileQueryKey(), profile);
		},
		gcTime: 0,
		meta: {
			success: 'Tax form signed',
			failure: 'Failed to sign the tax form',
		},
	});
}

export function signedTaxFormMutationOptions() {
	return mutationOptions({
		mutationFn: async () => {
			const { data, response } = await downloadHostTaxForm({
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(response, SIGNED_FORM_FILENAME),
			};
		},
		meta: { failure: 'Failed to download the tax form' },
	});
}

export function taxRecipientCopyMutationOptions() {
	return mutationOptions({
		mutationFn: async (year: number) => {
			const { data, response } = await downloadHostTaxRecipientCopy({
				path: { year },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(
					response,
					`${RECIPIENT_COPY_FILENAME_PREFIX}${year}${PDF_EXTENSION}`
				),
			};
		},
		meta: { failure: 'Failed to download the Form 1099' },
	});
}
