/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProvider } from '@snapflow/api-client';
import * as z from 'zod';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import type { NoticeTone } from '#lib/components/ui/notice.svelte';

const returnParam = z.string().optional();

export const gitProviderReturnSchema = z.object({
	connected: returnParam,
	pending: returnParam,
	error: returnParam,
});

interface GitProviderReturnNotice {
	tone: NoticeTone;
	title: string;
	description: string;
}

export function gitProviderReturnNotice(
	{ connected, pending, error }: z.output<typeof gitProviderReturnSchema>,
	providers: readonly GitProvider[]
): GitProviderReturnNotice | null {
	const nameOf = (id: string) =>
		providers.find((provider) => provider.id === id)?.name ??
		'The git provider';
	if (error) {
		return {
			tone: 'error',
			title: "The git provider couldn't be connected.",
			description: new SnapflowError('', { code: error }).message,
		};
	}
	if (pending) {
		return {
			tone: 'warning',
			title: `${nameOf(pending)} is waiting for approval.`,
			description:
				'An owner of the GitHub organization must approve the app. Choose Connect again after that.',
		};
	}
	if (connected) {
		return {
			tone: 'success',
			title: `${nameOf(connected)} is connected.`,
			description: 'Your services can now deploy from its repositories.',
		};
	}
	return null;
}
