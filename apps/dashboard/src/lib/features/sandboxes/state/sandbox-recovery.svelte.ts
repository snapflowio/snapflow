/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { sandboxBackupMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SandboxForkTreeModal from '#lib/features/sandboxes/components/recovery/sandbox-fork-tree-modal.svelte';
import SandboxNamedActionModal from '#lib/features/sandboxes/components/recovery/sandbox-named-action-modal.svelte';
import type { NamedRecoveryAction } from '#lib/features/sandboxes/lib/sandbox-recovery.ts';
import {
	backupBlockedReason,
	forkBlockedReason,
	SANDBOX_ACTION_PENDING_REASON,
	SANDBOX_WRITE_PERMISSION_REASON,
	SECRET_USE_PERMISSION_REASON,
	snapshotBlockedReason,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { ForkTree } from '#lib/features/sandboxes/state/fork-tree.svelte.ts';
import { RecursiveSandboxDelete } from '#lib/features/sandboxes/state/recursive-sandbox-delete.svelte.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

const FORK_TREE_OPTIONS = {
	size: ModalSize.Sheet,
	closeOnOutside: true,
} as const;

export class SandboxRecovery {
	readonly #sandboxesHref = resolve(Path.SANDBOXES);
	readonly #detail = getSandboxDetail();
	readonly #backupSubmission = new IdempotentSubmission();

	readonly sandbox = $derived(this.#detail.sandbox);

	readonly forkTree = new ForkTree(this.#detail);
	readonly recursiveDelete = new RecursiveSandboxDelete(() => ({
		onDeleted: () => void goto(this.#sandboxesHref),
		sandbox: this.#detail.sandbox,
	}));
	readonly backupMutation = createMutation(() =>
		sandboxBackupMutationOptions(this.sandbox.id, this.#backupSubmission)
	);

	readonly canDelete = $derived(this.#detail.canDelete);
	readonly #writeBlockedReason = $derived.by(() => {
		if (!this.#detail.canWrite) return SANDBOX_WRITE_PERMISSION_REASON;
		return this.#detail.pending ? SANDBOX_ACTION_PENDING_REASON : null;
	});
	readonly snapshotBlockedReason = $derived(
		this.#writeBlockedReason ?? snapshotBlockedReason(this.sandbox)
	);
	readonly forkBlockedReason = $derived(
		this.#writeBlockedReason ??
			(this.sandbox.usesSecrets && !this.#detail.canUseSecrets
				? SECRET_USE_PERMISSION_REASON
				: forkBlockedReason(this.sandbox))
	);
	readonly backupBlockedReason = $derived(
		this.#writeBlockedReason ?? backupBlockedReason(this.sandbox)
	);

	openNamedAction = (action: NamedRecoveryAction): void => {
		void modals.open(SandboxNamedActionModal, {
			sandbox: this.sandbox,
			action,
		});
	};

	openForkTree = (): void => {
		void modals.open(
			SandboxForkTreeModal,
			{ sandbox: this.sandbox, tree: this.forkTree },
			FORK_TREE_OPTIONS
		);
	};
}
