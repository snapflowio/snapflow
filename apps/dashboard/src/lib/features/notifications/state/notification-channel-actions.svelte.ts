/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationChannel } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	deleteNotificationChannelMutationOptions,
	testNotificationChannelMutationOptions,
	updateNotificationChannelMutationOptions,
} from '#lib/api/notification-channels.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import NotificationModal from '#lib/features/notifications/components/notification-modal.svelte';
import { deleteNotificationCopy } from '#lib/features/notifications/lib/notification-channel-form.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import PowerOff from '~icons/keyline-icons/power-off-two-tone';
import Power from '~icons/keyline-icons/power-two-tone';
import Send from '~icons/keyline-icons/send-two-tone';

const MODAL_OPTIONS = { size: ModalSize.Lg } as const;

export class NotificationChannelActions {
	readonly #permission = getOrganizationPermission();
	readonly #removal = createMutation(() =>
		deleteNotificationChannelMutationOptions()
	);
	readonly testMutation = createMutation(() =>
		testNotificationChannelMutationOptions()
	);
	readonly updateMutation = createMutation(() =>
		updateNotificationChannelMutationOptions()
	);
	readonly canWrite = $derived(
		this.#permission.can({ notifications: ['write'] })
	);
	readonly canDelete = $derived(
		this.#permission.can({ notifications: ['delete'] })
	);
	readonly #onRemoved: (() => void) | undefined;

	constructor(onRemoved?: () => void) {
		this.#onRemoved = onRemoved;
	}

	create = (): void => {
		void modals.open(NotificationModal, { channel: null }, MODAL_OPTIONS);
	};

	edit = (channel: NotificationChannel): void => {
		void modals.open(NotificationModal, { channel }, MODAL_OPTIONS);
	};

	confirmDelete = (channel: NotificationChannel): void => {
		void confirm({
			...deleteNotificationCopy(channel),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.#removal.mutateAsync(channel);
				this.#onRemoved?.();
			},
		});
	};

	sendTest = (channel: NotificationChannel): void => {
		this.testMutation.mutate(channel);
	};

	setEnabled = (channel: NotificationChannel, enabled: boolean): void => {
		this.updateMutation.mutate({ channel, body: { enabled } });
	};

	rowActions = (channel: NotificationChannel): ResourceRowAction[] => [
		{
			icon: Send,
			label: 'Send test notification',
			visible: this.canWrite,
			disabled: this.testMutation.isPending,
			onSelect: () => this.sendTest(channel),
		},
		{
			icon: channel.enabled ? PowerOff : Power,
			label: channel.enabled ? 'Disable' : 'Enable',
			visible: this.canWrite,
			disabled: this.updateMutation.isPending,
			onSelect: () => this.setEnabled(channel, !channel.enabled),
		},
		{
			icon: Pen,
			label: 'Edit',
			visible: this.canWrite,
			onSelect: () => this.edit(channel),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () => this.confirmDelete(channel),
		},
	];
}
