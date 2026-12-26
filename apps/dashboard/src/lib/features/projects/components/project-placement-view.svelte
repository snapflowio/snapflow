<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface ProjectPlacementViewProps {
	projectId: string;
}
const COUNTRIES_LABEL = 'Allowed countries';
const COUNTRY_LIMIT_MESSAGE = `Up to ${PLACEMENT_POLICY_COUNTRY_LIMIT} countries can be selected`;
</script>

<script lang="ts">
import { PLACEMENT_POLICY_COUNTRY_LIMIT } from '@snapflow/schemas/project/constants/project-placement-policy.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import { useProjectPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import {
	COUNTRY_OPTIONS,
	countryName,
} from '#lib/features/locations/lib/countries.ts';
import { ProjectPlacementEditor } from '#lib/features/projects/state/project-placement-editor.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

let { projectId }: ProjectPlacementViewProps = $props();

useProjectPane(() => ({ projectId }));

const editor = new ProjectPlacementEditor(() => projectId);
const disabled = $derived(!editor.canWrite || editor.saving);
const writeReason = $derived(
	editor.canWrite ? undefined : 'Ask a member who manages projects'
);
const countriesFull = $derived(
	editor.values.allowedCountries.length >= PLACEMENT_POLICY_COUNTRY_LIMIT
);
</script>

<SettingsPage
	title="Placement"
	description="Where this project's services, builds, previews and sandboxes may run."
	actions={editor.actions}
	query={editor.query}
	dirty={editor.dirty}
	onDiscard={editor.discard}
>
	{#if editor.query.data}
		{#if editor.violations.length > 0}
			<Notice
				tone="warning"
				title={`${pluralize(editor.violations.length, 'workload')} outside these rules`}
				description="They keep running where they are and move to an allowed machine the next time they are placed."
			/>
			<SectionCard title="Outside the rules" body="flush">
				{#each editor.violations as violation (violation.workloadId)}
					<SettingsRow label={violation.name} layout="inline">
						{violation.country
							? countryName(violation.country)
							: 'Unknown country'}
					</SettingsRow>
				{/each}
			</SectionCard>
		{/if}
		<SectionCard title="Rules">
			<SettingsRow
				label={COUNTRIES_LABEL}
				description={`Only machines in these countries are used. Leave empty to allow every country. Up to ${PLACEMENT_POLICY_COUNTRY_LIMIT}.`}
				layout="split"
				disabledReason={writeReason}
			>
				{#snippet control(id, describedBy)}
					<ChipDropdown
						{id}
						aria-label={COUNTRIES_LABEL}
						aria-describedby={describedBy}
						multiple
						searchable
						fullWidth
						placeholder="Every country"
						searchPlaceholder="Search countries"
						options={COUNTRY_OPTIONS}
						value={editor.values.allowedCountries}
						onChange={(countries) => {
							if (
								countriesFull &&
								countries.length > editor.values.allowedCountries.length
							) {
								announcer.announce(COUNTRY_LIMIT_MESSAGE);
								return;
							}
							editor.edit('allowedCountries', countries);
						}}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
			<SettingsRow
				label="Verified machines only"
				description="Use only machines of hosts that passed staff verification."
				layout="toggle"
				disabledReason={writeReason}
			>
				{#snippet control(id, describedBy)}
					<Switch
						{id}
						aria-describedby={describedBy}
						bind:checked={
							() => editor.values.verifiedOnly,
							(verifiedOnly) => editor.edit('verifiedOnly', verifiedOnly)
						}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
		</SectionCard>
	{:else if editor.query.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the project"
			retrying={editor.query.isFetching}
			onRetry={() => void editor.query.refetch()}
		/>
	{:else}
		<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</SettingsPage>
