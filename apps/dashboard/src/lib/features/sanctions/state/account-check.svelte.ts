/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type SanctionsAccountCheck,
	SanctionsAccountCheckState,
} from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	createSanctionsAppealMutationOptions,
	sanctionsAccountCheckQueryOptions,
	sanctionsAppealsQueryOptions,
} from '#lib/api/sanctions-appeals.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import {
	type HeaderAction,
	saveDiscardActions,
} from '#lib/components/page/header-actions.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	EMPTY_SANCTIONS_APPEAL,
	sanctionsAppealSchema,
} from '#lib/features/sanctions/lib/account-check.ts';

const SEND_LABEL = 'Send request';

interface AccountCheckFormStatus {
	dirty: boolean;
	submitting: boolean;
}

export class AccountCheck {
	readonly #permission = getOrganizationPermission();
	readonly checkQuery = createQuery(() => sanctionsAccountCheckQueryOptions());
	readonly canRead = $derived.by(() =>
		this.#permission.can({ billing: ['read'] })
	);
	readonly appealsQuery = createQuery(() => ({
		...sanctionsAppealsQueryOptions(),
		enabled: this.canRead,
	}));
	readonly #submit = createMutation(() =>
		createSanctionsAppealMutationOptions()
	);

	readonly check: SanctionsAccountCheck | undefined = $derived(
		this.checkQuery.data
	);
	readonly canWrite = $derived.by(() =>
		this.#permission.can({ billing: ['manage'] })
	);
	readonly underCheck = $derived(
		this.check !== undefined &&
			this.check.state !== SanctionsAccountCheckState.Clear
	);
	readonly open = $derived(
		this.underCheck && this.check?.appealAllowed === true && this.canWrite
	);

	readonly form = createAppForm(() => ({
		defaultValues: EMPTY_SANCTIONS_APPEAL,
		validationLogic: revalidateLogic(),
		validators: { onDynamic: sanctionsAppealSchema },
		onSubmit: async ({ value }) => {
			const sent = await submitMutation(() =>
				this.#submit.mutateAsync({ body: { text: value.text.trim() } })
			);
			if (sent) this.form.reset();
		},
	}));
	readonly #status: { readonly current: AccountCheckFormStatus } =
		this.form.useSelector((state) => ({
			dirty: !state.isDefaultValue,
			submitting: state.isSubmitting,
		}));

	readonly actions: HeaderAction[] = $derived(
		this.open
			? saveDiscardActions({
					dirty: this.dirty,
					saving: this.sending,
					saveLabel: SEND_LABEL,
					onSave: () => void this.form.handleSubmit(),
					onDiscard: () => this.discard(),
				})
			: []
	);

	get dirty(): boolean {
		return this.#status.current.dirty;
	}

	get sending(): boolean {
		return this.#status.current.submitting || this.#submit.isPending;
	}

	discard = (): void => {
		this.form.reset();
	};
}
