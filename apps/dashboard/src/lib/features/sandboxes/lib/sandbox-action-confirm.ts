/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	SandboxBulkAction,
	SandboxReference,
	SandboxStopOptions,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import {
	type ConfirmCopy,
	ConfirmTone,
	confirm,
	confirmDetails,
} from '#lib/components/ui/modal/confirm.ts';
import SandboxStopGraceField from '#lib/features/sandboxes/components/sandbox-stop-grace-field.svelte';
import {
	SANDBOX_ACTION_COPY,
	sandboxCountLabel,
} from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import { SandboxStopDraft } from '#lib/features/sandboxes/state/sandbox-stop-draft.svelte.ts';

export type SandboxActionTarget = SandboxReference;

export interface SandboxActionRequest {
	action: SandboxBulkAction;
	targets: readonly SandboxActionTarget[];
	stop?: SandboxStopOptions;
}

export type SandboxActionPerformer = (
	request: SandboxActionRequest
) => Promise<() => void>;

const SINGLE_SUBJECT = 'this sandbox';
const MIXED_STATES_NOTE =
	' Selected sandboxes that cannot change are left as is.';
const RETAINED_NOTE = ' Accounting and audit evidence is retained.';

function sandboxActionCopy({
	action,
	targets,
}: SandboxActionRequest): ConfirmCopy {
	const copy = SANDBOX_ACTION_COPY[action];
	const count = targets.length;
	const single = count === 1;
	const subject = single
		? (targets[0]?.name ?? SINGLE_SUBJECT)
		: sandboxCountLabel(count);
	const title = `${copy.label} ${single ? 'sandbox' : 'sandboxes'}`;
	if (action === 'delete') {
		return {
			title,
			text: [
				'Are you sure you want to delete ',
				{ text: subject, bold: true },
				'? ',
				{
					text: single ? 'It will be destroyed.' : 'They will be destroyed.',
					error: true,
				},
				RETAINED_NOTE,
			],
			confirmLabel: copy.label,
		};
	}
	return {
		title,
		text: [
			`${copy.label} `,
			{ text: subject, bold: true },
			'?',
			copy.consequence && ` ${copy.consequence}`,
			!single && MIXED_STATES_NOTE,
		],
		confirmLabel: copy.label,
	};
}

export function confirmSandboxAction(
	request: SandboxActionRequest,
	perform: SandboxActionPerformer
): void {
	const draft =
		request.action === 'stop' ? new SandboxStopDraft(request.stop) : null;
	let followUp: (() => void) | null = null;
	void confirm({
		...sandboxActionCopy(request),
		tone:
			request.action === 'delete' ? ConfirmTone.Danger : ConfirmTone.Default,
		details: draft
			? confirmDetails(SandboxStopGraceField, { draft })
			: undefined,
		disabledReason: () => draft?.error,
		action: async () => {
			followUp = await perform(
				draft ? { ...request, stop: draft.options } : request
			);
		},
		failure: null,
	}).then((confirmed) => {
		if (confirmed) followUp?.();
	});
}
