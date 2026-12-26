<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { AbuseReportCategory } from '@snapflow/api-client';
import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import { abuseReportUrlField } from '@snapflow/schemas/abuse/fields/abuse-report-url.field';
import { ABUSE_CATEGORY_LABEL } from '#lib/features/abuse/lib/abuse-appeal.ts';

const CATEGORY_OPTIONS = Object.values(AbuseReportCategory).map((value) => ({
	value,
	label: ABUSE_CATEGORY_LABEL[value],
}));
const URL_QUERY_PARAMETER = 'url';
const DEFAULT_CATEGORY = AbuseReportCategory.Phishing;

const SUBMIT_FAILED = 'Could not send the report';

interface ReportAbuseModalProps {
	abuseHref: string;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { submitSignedInAbuseReportMutationOptions } from '#lib/api/abuse-reports.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';

let { abuseHref }: ReportAbuseModalProps = $props();

const modal = useModal();

const categoryId = $props.id();
const urlId = `${categoryId}-url`;
const urlErrorId = `${urlId}-error`;
const urlHintId = `${urlId}-hint`;
const descriptionId = `${categoryId}-description`;
const submission = createMutation(() =>
	submitSignedInAbuseReportMutationOptions()
);

let category = $state<AbuseReportCategory>(DEFAULT_CATEGORY);
let url = $state('');
let description = $state('');
let goodFaith = $state(false);

const pending = $derived(modal.pending);
const copyright = $derived(category === AbuseReportCategory.Copyright);
const publicFormHref = $derived.by(() => {
	const href = new URL(abuseHref);
	if (url.trim()) href.searchParams.set(URL_QUERY_PARAMETER, url.trim());
	return href.href;
});
const urlCheck = $derived(abuseReportUrlField.safeParse(url.trim()));
const urlError = $derived(
	url.trim() ? (urlCheck.error?.issues[0]?.message ?? null) : null
);
const ready = $derived(
	!copyright && urlCheck.success && description.trim().length > 0 && goodFaith
);

modal.guard({
	dirty: () => url.trim() !== '' || description.trim() !== '',
});

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (!ready) return;
	let sent = false;
	await modal.run(async () => {
		await submission.mutateAsync({
			category,
			url: url.trim(),
			description: description.trim(),
			goodFaith: true,
		});
		sent = true;
	}, SUBMIT_FAILED);
	if (sent) modal.settle();
}
</script>

<ModalHeader>Report abuse</ModalHeader>
<form class="contents" onsubmit={submit}>
	<ModalBody>
		<ModalField label="Category" for={categoryId} required>
			<ChipDropdown
				id={categoryId}
				aria-label="Category"
				options={CATEGORY_OPTIONS}
				bind:value={category}
				align="start"
				fullWidth
				disabled={pending}
			/>
		</ModalField>
		<ModalField
			label="URL"
			for={urlId}
			required
			error={urlError}
			errorId={urlErrorId}
			hintId={urlHintId}
			hint="The exact address of the content. Never attach or upload the content itself."
		>
			<ChipInput
				id={urlId}
				type="url"
				aria-required="true"
				aria-describedby={urlError ? urlErrorId : urlHintId}
				error={urlError !== null}
				bind:value={url}
				maxlength={ABUSE_INTAKE_LIMITS.maximumUrlLength}
				placeholder="https://"
				autocomplete="off"
				disabled={pending}
			/>
		</ModalField>
		{#if copyright}
			<Notice>
				{#snippet title()}
					Copyright reports need a full DMCA notice
				{/snippet}
				{#snippet info()}
					Send it through the
					<a
						class="underline underline-offset-4"
						href={publicFormHref}
						target="_blank"
						rel="noopener noreferrer"
						>public abuse form</a
					>, which asks for every element 17 U.S.C. § 512(c)(3) requires.
				{/snippet}
			</Notice>
		{:else}
			<ModalField label="What is wrong" for={descriptionId} required>
				<ChipTextarea
					id={descriptionId}
					aria-required="true"
					bind:value={description}
					maxlength={ABUSE_INTAKE_LIMITS.maximumTextLength}
					placeholder="Describe the abuse and how you found it"
					disabled={pending}
				/>
			</ModalField>
			<LabeledCheckbox bind:checked={goodFaith} disabled={pending}>
				I believe in good faith that this report is accurate.
			</LabeledCheckbox>
		{/if}
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip loading={pending} type="submit" variant="primary" disabled={!ready}>
				Send report
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
