<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SupportAccessFormValues } from '#lib/features/support-access/lib/support-access-grant.ts';

const REASON_ROWS = 3;

export interface SupportAccessRequest {
	reason: string;
	durationHours: number;
	noticeWithheld: boolean;
}

interface SupportAccessGrantModalProps {
	title: string;
	description: string;
	submitLabel: string;
	emergency?: boolean;
	submit: (request: SupportAccessRequest) => Promise<unknown>;
}

const EMPTY_GRANT: SupportAccessFormValues = {
	reason: '',
	durationHours: DEFAULT_SUPPORT_ACCESS_DURATION,
	noticeWithheld: false,
};
</script>

<script lang="ts">
import { SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH } from '@snapflow/schemas/support-access/constants/support-access.constants';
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
import {
	DEFAULT_SUPPORT_ACCESS_DURATION,
	SUPPORT_ACCESS_DURATION_OPTIONS,
	supportAccessFormSchema,
} from '#lib/features/support-access/lib/support-access-grant.ts';

let {
	title,
	description,
	submitLabel,
	emergency = false,
	submit,
}: SupportAccessGrantModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_GRANT,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: supportAccessFormSchema },
	onSubmit: async ({ value }) => {
		const sent = await submitMutation(() =>
			submit({
				reason: value.reason.trim(),
				durationHours: Number(value.durationHours),
				noticeWithheld: emergency && value.noticeWithheld,
			})
		);
		if (sent) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: state.isDirty,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>{title}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-(--text-muted) text-sm">{description}</p>
			<form.AppField name="reason">
				{#snippet children(field)}
					<field.TextareaField
						label="Reason"
						rows={REASON_ROWS}
						maxlength={SUPPORT_ACCESS_REASON_MAXIMUM_LENGTH}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="durationHours">
				{#snippet children(field)}
					<field.SelectField
						label="Duration"
						options={SUPPORT_ACCESS_DURATION_OPTIONS}
					/>
				{/snippet}
			</form.AppField>
			{#if emergency}
				<form.AppField name="noticeWithheld">
					{#snippet children(field)}
						<field.SwitchField
							label="Legal order forbids a notice"
							description="When on, the owners are never told about this access."
						/>
					{/snippet}
				</form.AppField>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>{submitLabel}</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
