<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { OfacReport } from '@snapflow/api-client';
import PanelSection, {
	PANEL_CODE_CLASS,
} from '#lib/components/detail/panel-section.svelte';
import { scrollRegion } from '#lib/components/detail/scroll-region.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import {
	OFAC_REPORT_KIND_LABEL,
	ofacReportOverdue,
} from '#lib/features/admin/lib/lists/ofac-reports-list.ts';
import { formatDateTime } from '#lib/utils/format.ts';

const OVERDUE_SUFFIX = ' (overdue)';
const PAYLOAD_INDENT = 2;

interface OfacReportDetailsProps {
	report: OfacReport;
}

let { report }: OfacReportDetailsProps = $props();

const due = $derived(
	`${formatDateTime(report.dueAt)}${
		ofacReportOverdue(report, Date.now()) ? OVERDUE_SUFFIX : ''
	}`
);
const payload = $derived(JSON.stringify(report.payload, null, PAYLOAD_INDENT));
</script>

<div class="flex flex-col">
	<PanelSection title="Report">
		<KeyValueList framed={false}>
			<KeyValueRow label="Kind" value={OFAC_REPORT_KIND_LABEL[report.kind]} />
			<KeyValueRow
				label="Case"
				value={report.caseId}
				mono
				copy={report.caseId}
			/>
			<KeyValueRow label="Due" value={due} />
			<KeyValueRow
				label="Records until"
				value={report.recordsUntil ? formatDateTime(report.recordsUntil) : null}
			/>
			<KeyValueRow
				label="Filed"
				value={report.filedAt ? formatDateTime(report.filedAt) : null}
				empty="Not filed"
			/>
			<KeyValueRow
				label="ORS reference"
				value={report.orsReference}
				copy={report.orsReference}
			/>
			{#if report.closedAt}
				<KeyValueRow
					label="Closed as not required"
					value={formatDateTime(report.closedAt)}
				/>
				<KeyValueRow
					label="Closed by"
					value={report.closedByUserId}
					mono
					copy={report.closedByUserId}
				/>
				<KeyValueRow label="Note" value={report.closedNote} />
			{/if}
		</KeyValueList>
	</PanelSection>
	<PanelSection title="Payload">
		{#snippet action()}
			<CopyCodeButton code={payload} label="Copy payload" />
		{/snippet}
		<pre
			{...scrollRegion('Report payload')}
			class={[
				PANEL_CODE_CLASS,
				'max-h-75 whitespace-pre-wrap break-all outline-none focus-visible:focus-ring-inset',
			]}
		>{payload}</pre>
	</PanelSection>
</div>
