/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ExposureBackendState } from '@snapflow/api-client';
import * as z from 'zod';
import type {
	CutoverAction,
	CutoverActionRequest,
} from '#lib/api/admin/cutovers.ts';
import type {
	ConfirmCopy,
	ConfirmText,
} from '#lib/components/ui/modal/confirm.ts';
import {
	adminSearchField,
	adminSortFields,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { titleCase } from '#lib/utils/text.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';

interface CutoverActionCopy {
	label: string;
	title: string;
	confirm: string;
}

export const CUTOVER_ACTION_COPY: Record<CutoverAction, CutoverActionCopy> = {
	begin: {
		label: 'Begin cutover',
		title: 'Begin cutover',
		confirm: 'Begin',
	},
	verify: {
		label: 'Verify and activate',
		title: 'Verify and activate',
		confirm: 'Verify',
	},
	rollback: {
		label: 'Roll back',
		title: 'Roll back cutover',
		confirm: 'Roll back',
	},
};

export const CUTOVER_ACTION_ICONS = {
	begin: Play,
	verify: Check,
	rollback: RotateCcw,
};

export const CUTOVER_ACTION_ORDER: readonly CutoverAction[] = [
	'begin',
	'verify',
	'rollback',
];

export const CUTOVER_SORT_OPTIONS = [
	{ id: 'exposure', label: 'Exposure' },
	{ id: 'started', label: 'Started' },
	{ id: 'verified', label: 'Verified' },
] as const;

export const CUTOVER_STATE_OPTIONS = Object.values(ExposureBackendState).map(
	(state) => ({
		label: titleCase(state),
		value: state,
	})
);

export const CUTOVER_FILTER_KEYS = ['state'] as const;

export const cutoversSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['exposure', 'started', 'verified']),
	state: searchParamArray(z.enum(ExposureBackendState)).catch([]),
});

function cutoverConfirmText(request: CutoverActionRequest): ConfirmText {
	const exposure = { text: request.cutover.exposureId, bold: true };
	switch (request.action) {
		case 'begin':
			return [
				'Begins a version-fenced DNS cutover of ',
				exposure,
				' to edge ',
				{ text: request.cutover.edgeId, bold: true },
				'.',
			];
		case 'verify':
			return [
				'Checks the canary SLOs for ',
				exposure,
				' and, if they pass, activates the new edge.',
			];
		case 'rollback':
			return [
				'Rolling back ',
				exposure,
				' ',
				{
					text: 'restores the acknowledged predecessor edge.',
					error: true,
				},
			];
	}
}

export function cutoverConfirmCopy(request: CutoverActionRequest): ConfirmCopy {
	const copy = CUTOVER_ACTION_COPY[request.action];
	return {
		title: copy.title,
		text: cutoverConfirmText(request),
		confirmLabel: copy.confirm,
	};
}
