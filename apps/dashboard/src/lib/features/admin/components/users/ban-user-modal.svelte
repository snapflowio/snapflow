<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminUser } from '@snapflow/api-client';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import type { AdminUserBan } from '#lib/api/admin/users.ts';
import {
	durationMinuteOptions,
	MINIMUM_DURATION_MINUTES,
} from '#lib/features/admin/lib/forms/admin-duration-options.ts';

const BAN_DURATION_OPTIONS = durationMinuteOptions('Until unbanned');

const banSchema = z.object({
	banReason: z.string().trim().min(1, 'A reason is required'),
	durationMinutes: z
		.string()
		.refine(
			(value) => value === '' || Number(value) >= MINIMUM_DURATION_MINUTES,
			'Enter at least one minute'
		),
});

const EMPTY_BAN = { banReason: '', durationMinutes: '' };

interface BanUserModalProps {
	user: AdminUser;
	onBan: (ban: AdminUserBan) => Promise<unknown>;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { user, onBan }: BanUserModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_BAN,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: banSchema },
	onSubmit: async ({ value }) => {
		const submitted = await submitMutation(() =>
			onBan({
				user,
				banReason: value.banReason.trim(),
				banExpiresIn: value.durationMinutes
					? Number(value.durationMinutes) * SECONDS_PER_MINUTE
					: undefined,
			})
		);
		if (submitted) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>Ban user</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">
				Banning
				<strong class="font-medium text-(--text-primary)">{user.email}</strong>
				<span class="text-(--text-error)"
					>signs them out everywhere and blocks them from signing back in.</span
				>
				You can unban them later.
			</p>
			<form.AppField name="banReason">
				{#snippet children(field)}
					<field.TextareaField
						label="Reason"
						placeholder="Shown when they try to sign in"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="durationMinutes">
				{#snippet children(field)}
					<field.DurationField
						label="Duration"
						minimum={MINIMUM_DURATION_MINUTES}
						options={BAN_DURATION_OPTIONS}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton variant="destructive">Ban user</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
