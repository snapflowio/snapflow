/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WebhookEndpoint } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { silentSuccessMutation } from '#lib/api/client/mutation-meta.ts';
import {
	createWebhookEndpointMutationOptions,
	deleteWebhookEndpointMutationOptions,
	rotateWebhookSecretMutationOptions,
	sendWebhookTestMutationOptions,
	updateWebhookEndpointMutationOptions,
} from '#lib/api/webhooks.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import WebhookEndpointFormModal from '#lib/features/webhooks/components/webhook-endpoint-form-modal.svelte';
import WebhookSecretModal from '#lib/features/webhooks/components/webhook-secret-modal.svelte';
import { deleteEndpointCopy } from '#lib/features/webhooks/lib/webhook-display.ts';
import {
	toWebhookEndpointBody,
	type WebhookEndpointFormValues,
} from '#lib/features/webhooks/lib/webhook-endpoint-form.ts';

export interface RevealedWebhookSecret {
	secret: string;
	url: string;
}

const FORM_OPTIONS = { size: ModalSize.Sheet } as const;

function createTestMutation(viewedEndpointId: () => string | undefined) {
	return createMutation(() =>
		sendWebhookTestMutationOptions(viewedEndpointId())
	);
}

export class WebhookEndpointActions {
	readonly #permission = getOrganizationPermission();

	readonly #createMutation = createMutation(() =>
		silentSuccessMutation(createWebhookEndpointMutationOptions())
	);
	readonly updateMutation = createMutation(() =>
		updateWebhookEndpointMutationOptions()
	);
	readonly #deleteMutation = createMutation(() =>
		deleteWebhookEndpointMutationOptions()
	);
	readonly #rotateMutation = createMutation(() =>
		silentSuccessMutation(rotateWebhookSecretMutationOptions())
	);
	readonly testMutation: ReturnType<typeof createTestMutation>;

	readonly canWrite = $derived(this.#permission.can({ webhooks: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ webhooks: ['delete'] }));

	readonly #onDeleted: () => void;

	constructor(
		viewedEndpointId: () => string | undefined,
		onDeleted: () => void
	) {
		this.testMutation = createTestMutation(viewedEndpointId);
		this.#onDeleted = onDeleted;
	}

	openCreate = (): void => {
		void modals.open(
			WebhookEndpointFormModal,
			{ actions: this, endpoint: null },
			FORM_OPTIONS
		);
	};

	openEdit = (endpoint: WebhookEndpoint): void => {
		void modals.open(
			WebhookEndpointFormModal,
			{ actions: this, endpoint },
			FORM_OPTIONS
		);
	};

	openRotate = (endpoint: WebhookEndpoint): void => {
		void modals.open(WebhookSecretModal, { actions: this, endpoint });
	};

	confirmDelete = (endpoint: WebhookEndpoint): void => {
		void confirm({
			...deleteEndpointCopy(endpoint),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.#deleteMutation.mutateAsync(endpoint);
				this.#onDeleted();
			},
		});
	};

	save = async (
		endpoint: WebhookEndpoint | null,
		values: WebhookEndpointFormValues
	): Promise<RevealedWebhookSecret | null> => {
		const body = toWebhookEndpointBody(values);
		if (endpoint) {
			await this.updateMutation.mutateAsync({ endpoint, body });
			return null;
		}
		const created = await this.#createMutation.mutateAsync(body);
		return { secret: created.secret, url: created.endpoint.url };
	};

	rotate = async (
		endpoint: WebhookEndpoint
	): Promise<RevealedWebhookSecret> => {
		const result = await this.#rotateMutation.mutateAsync(endpoint);
		return { secret: result.secret, url: result.endpoint.url };
	};

	setEnabled = (endpoint: WebhookEndpoint, enabled: boolean): void => {
		this.updateMutation.mutate({ endpoint, body: { enabled } });
	};

	sendTest = (endpoint: WebhookEndpoint): void => {
		this.testMutation.mutate(endpoint);
	};
}
