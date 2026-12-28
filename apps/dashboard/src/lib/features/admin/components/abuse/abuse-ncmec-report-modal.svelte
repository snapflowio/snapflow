<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { NcmecReportInput } from '#lib/api/admin/abuse-cases.ts';

interface AbuseNcmecReportModalProps {
	onRecord: (body: NcmecReportInput) => Promise<unknown>;
}
</script>

<script lang="ts">
import * as z from 'zod';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	EMPTY_NCMEC_REPORT,
	type NcmecReportValues,
	ncmecReportSchema,
} from '#lib/features/admin/lib/abuse-case-review.ts';

let { onRecord }: AbuseNcmecReportModalProps = $props();

const modal = useModal();
const reportIdId = $props.id();
const reportIdErrorId = `${reportIdId}-error`;
const reportedAtId = `${reportIdId}-reported-at`;
const reportedAtErrorId = `${reportedAtId}-error`;
let values = $state<NcmecReportValues>({ ...EMPTY_NCMEC_REPORT });
let errors = $state<Partial<Record<keyof NcmecReportValues, string>>>({});

modal.guard({
	dirty: () =>
		values.reportId.trim().length > 0 || values.reportedAt.length > 0,
});

async function submit(): Promise<void> {
	const parsed = ncmecReportSchema.safeParse(values);
	if (!parsed.success) {
		const { fieldErrors } = z.flattenError(parsed.error);
		errors = {
			reportId: fieldErrors.reportId?.[0],
			reportedAt: fieldErrors.reportedAt?.[0],
		};
		return;
	}
	errors = {};
	const recorded = await modal.run(async () => {
		await onRecord(parsed.data);
		return true;
	}, null);
	if (recorded) modal.settle();
}
</script>

<ModalHeader>Record NCMEC report</ModalHeader>
<ModalBody>
	<p class="text-(--text-muted) text-sm">
		Recording the CyberTipline report keeps the case evidence for the period the
		law requires.
	</p>
	<ModalField
		label="Report ID"
		for={reportIdId}
		required
		error={errors.reportId}
		errorId={reportIdErrorId}
	>
		<ChipInput
			id={reportIdId}
			aria-required="true"
			aria-describedby={errors.reportId ? reportIdErrorId : undefined}
			disabled={modal.pending}
			error={errors.reportId !== undefined}
			bind:value={values.reportId}
		/>
	</ModalField>
	<ModalField
		label="Reported at"
		for={reportedAtId}
		required
		error={errors.reportedAt}
		errorId={reportedAtErrorId}
	>
		<ChipInput
			id={reportedAtId}
			aria-required="true"
			aria-describedby={errors.reportedAt ? reportedAtErrorId : undefined}
			type="datetime-local"
			disabled={modal.pending}
			error={errors.reportedAt !== undefined}
			bind:value={values.reportedAt}
		/>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			onclick={() => void submit()}
		>
			Record report
		</Chip>
	{/snippet}
</ModalFooter>
