<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminOrganization } from '@snapflow/api-client';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH } from '@snapflow/schemas/organization/constants/organization-suspension.constants';
import * as z from 'zod';
import type { AdminOrganizationSuspension } from '#lib/api/admin/organizations.ts';
import {
	durationMinuteOptions,
	MINIMUM_DURATION_MINUTES,
} from '#lib/features/admin/lib/forms/admin-duration-options.ts';
import { wholeNumberText } from '#lib/utils/format.ts';

const SUSPENSION_DURATION_OPTIONS = durationMinuteOptions('Until unsuspended');

const suspensionSchema = z.object({
	reason: z
		.string()
		.trim()
		.min(1, 'A reason is required')
		.max(ORGANIZATION_SUSPENSION_REASON_MAX_LENGTH),
	durationMinutes: z
		.string()
		.refine(
			(value) => value === '' || Number(value) >= MINIMUM_DURATION_MINUTES,
			'Enter at least one minute'
		),
	cleanupGracePeriodHours: wholeNumberText({
		optional: true,
		message: 'Enter a whole number of hours',
	}),
});

const EMPTY_SUSPENSION = {
	reason: '',
	durationMinutes: '',
	cleanupGracePeriodHours: '',
};

interface SuspendOrganizationModalProps {
	organization: AdminOrganization;
	onSuspend: (suspension: AdminOrganizationSuspension) => Promise<unknown>;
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

let { organization, onSuspend }: SuspendOrganizationModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_SUSPENSION,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: suspensionSchema },
	onSubmit: async ({ value }) => {
		const gracePeriod = value.cleanupGracePeriodHours.trim();
		const submitted = await submitMutation(() =>
			onSuspend({
				organization,
				suspension: {
					reason: value.reason.trim(),
					until: value.durationMinutes
						? new Date(
								Date.now() +
									Number(value.durationMinutes) * MILLISECONDS_PER_MINUTE
							).toISOString()
						: undefined,
					cleanupGracePeriodHours: gracePeriod
						? Number(gracePeriod)
						: undefined,
				},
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

<ModalHeader>Suspend organization</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">
				Suspending
				<strong class="font-medium text-(--text-primary)"
					>{organization.name}</strong
				>
				<span class="text-(--text-error)"
					>closes its pages and API to its members until the suspension
					ends.</span
				>
				They see the reason. Its workloads stop after the cleanup grace period.
			</p>
			<form.AppField name="reason">
				{#snippet children(field)}
					<field.TextareaField
						label="Reason"
						placeholder="Shown to the members of the organization"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="durationMinutes">
				{#snippet children(field)}
					<field.DurationField
						label="Duration"
						minimum={MINIMUM_DURATION_MINUTES}
						options={SUSPENSION_DURATION_OPTIONS}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="cleanupGracePeriodHours">
				{#snippet children(field)}
					<field.TextField
						label="Cleanup grace period in hours (optional)"
						inputmode="numeric"
						placeholder="Platform default"
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton variant="destructive"
					>Suspend organization</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
