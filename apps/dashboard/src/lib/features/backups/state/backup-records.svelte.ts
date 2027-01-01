/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Deployment } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	type BackupDeletion,
	type BackupKind,
	type RecurringBackup,
	runBackupMutationOptions,
} from '#lib/api/backups.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import DeleteBackupModal from '#lib/features/backups/components/delete-backup-modal.svelte';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { goto } from '$app/navigation';
import Play from '~icons/keyline-icons/play-two-tone';
import { BackupAccess } from './backup-access.svelte.ts';

interface BackupRemoval<TBackup extends RecurringBackup> {
	mutateAsync: (deletion: BackupDeletion<TBackup>) => Promise<unknown>;
}

interface BackupRecordsOptions<TBackup extends RecurringBackup> {
	kind: BackupKind;
	detail: ServiceDetail;
	removal: BackupRemoval<TBackup>;
	backups: () => readonly TBackup[];
	label: (backup: TBackup) => string;
}

const DELETE_OPTIONS = { size: ModalSize.Sm } as const;

export class BackupRecords<TBackup extends RecurringBackup> {
	readonly #options: BackupRecordsOptions<TBackup>;
	readonly access = new BackupAccess();
	readonly run;

	openId = $state<string | null>(null);

	readonly opened: TBackup | null = $derived.by(
		() => this.#options.backups().find(({ id }) => id === this.openId) ?? null
	);

	constructor(options: BackupRecordsOptions<TBackup>) {
		this.#options = options;
		this.run = createMutation(() => runBackupMutationOptions(options.kind));
	}

	get runHref(): ((deploymentId: string) => string) | null {
		const { detail } = this.#options;
		return detail.canReadDeployments ? detail.deploymentHref : null;
	}

	open = (id: string): void => {
		this.openId = id;
	};

	close = (): void => {
		this.openId = null;
	};

	showRun = ({ id }: Deployment): void => {
		if (this.runHref) void goto(this.runHref(id));
	};

	start = (backup: TBackup): void => {
		this.run.mutate(backup, { onSuccess: this.showRun });
	};

	confirmDelete = (backup: TBackup): void => {
		const { removal, label } = this.#options;
		void modals.open(
			DeleteBackupModal,
			{
				name: label(backup),
				remove: async (deleteFiles: boolean) => {
					await removal.mutateAsync({ backup, deleteFiles });
					if (this.openId === backup.id) this.close();
				},
			},
			DELETE_OPTIONS
		);
	};

	rowActions = (backup: TBackup): ResourceRowAction[] => [
		{
			icon: Play,
			label: 'Back up now',
			visible: this.access.canWrite,
			disabled: this.run.isPending,
			onSelect: () => this.start(backup),
		},
	];
}
