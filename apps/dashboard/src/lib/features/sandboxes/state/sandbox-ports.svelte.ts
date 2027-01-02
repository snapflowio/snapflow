/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Exposure,
	ExposureKind,
	ExposureObservedState,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import {
	closeSandboxPortMutationOptions,
	ensureSandboxPortMutationOptions,
	grantSandboxExposureAccess,
	sandboxExposuresQueryOptions,
} from '#lib/api/sandboxes/exposure.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	closePortCopy,
	isPortProtected,
	portAddress,
} from '#lib/features/sandboxes/lib/sandbox-ports.ts';
import {
	isSandboxInteractive,
	SANDBOX_WRITE_PERMISSION_REASON,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { openResolvedUrlInNewTab } from '#lib/utils/open-new-tab.ts';
import SquareArrowUpRight from '~icons/keyline-icons/square-arrow-up-right-two-tone';
import X from '~icons/keyline-icons/x-two-tone';

const START_TO_OPEN_REASON = 'Start the sandbox to open a port';
const CLOSE_FAILURE = 'Failed to close the port';
const NO_ADDRESS_MESSAGE =
	'The port has no address yet. Try again in a moment.';

export class SandboxPorts {
	readonly #detail = getSandboxDetail();
	readonly query = createQuery(() =>
		sandboxExposuresQueryOptions(this.#detail.sandboxId)
	);
	readonly #ensure = createMutation(() =>
		ensureSandboxPortMutationOptions(this.#detail.sandboxId)
	);
	readonly #close = createMutation(() =>
		closeSandboxPortMutationOptions(this.#detail.sandboxId)
	);

	readonly ports: readonly Exposure[] = $derived(
		this.query.data?.filter(({ kind }) => kind !== ExposureKind.System) ?? []
	);
	readonly running = $derived(isSandboxInteractive(this.#detail.sandbox));
	readonly openBlockedReason = $derived.by(() => {
		if (!this.#detail.canWrite) return SANDBOX_WRITE_PERMISSION_REASON;
		return this.running ? null : START_TO_OPEN_REASON;
	});

	openPreview = (port: number): Promise<void> =>
		this.#openInNewTab(() => this.#ensure.mutateAsync(port));

	rowActions = (exposure: Exposure): readonly ResourceRowAction[] => [
		{
			label: 'Open',
			icon: SquareArrowUpRight,
			visible: exposure.kind === ExposureKind.Http,
			disabled: this.openBlockedReason !== null,
			disabledReason: this.openBlockedReason ?? undefined,
			onSelect: () => void this.#openInNewTab(async () => exposure),
		},
		{
			label: 'Close port',
			icon: X,
			destructive: true,
			visible:
				this.#detail.canDelete &&
				exposure.observedState !== ExposureObservedState.Deleting,
			onSelect: () => void this.confirmClose(exposure),
		},
	];

	confirmClose = async (exposure: Exposure): Promise<void> => {
		const closed = await confirm({
			...closePortCopy(exposure),
			tone: ConfirmTone.Danger,
			failure: CLOSE_FAILURE,
			action: () => this.#close.mutateAsync(exposure),
		});
		if (closed) toast.success(`Closing port ${exposure.targetPort}`);
	};

	#openInNewTab(resolve: () => Promise<Exposure>): Promise<void> {
		return openResolvedUrlInNewTab(
			async () => this.#url(await resolve()),
			(error) => showApiError(error, 'Failed to open the port')
		);
	}

	async #url(exposure: Exposure): Promise<string> {
		if (isPortProtected(exposure)) {
			const access = await grantSandboxExposureAccess(
				this.#detail.sandbox,
				exposure.id
			);
			return access.url;
		}
		const address = portAddress(exposure);
		if (!address) throw new Error(NO_ADDRESS_MESSAGE);
		return address;
	}
}
