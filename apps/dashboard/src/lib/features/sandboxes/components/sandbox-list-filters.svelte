<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { WorkloadState } from '@snapflow/api-client';
import { MINIMUM_SANDBOX_RESOURCE_FILTER } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import { sandboxStateLabel } from '#lib/features/sandboxes/lib/sandbox-state.ts';

const FILTERABLE_STATES = Object.values(WorkloadState).filter(
	(state) => state !== WorkloadState.Destroyed
);
const STATE_OPTIONS = FILTERABLE_STATES.map((state) => ({
	value: state,
	label: sandboxStateLabel(state),
}));
const STATE_VALUES = new Set<string>(FILTERABLE_STATES);
const ANY_PROJECT = '';
const OUTSIDE_PROJECTS = 'outside';
const ANY_ENVIRONMENT = '';
const PROJECT_OPTIONS = [
	{ value: ANY_PROJECT, label: 'Any project' },
	{ value: OUTSIDE_PROJECTS, label: OUTSIDE_PROJECTS_LABEL },
];
const ANY_ENVIRONMENT_OPTION = {
	value: ANY_ENVIRONMENT,
	label: 'Any environment',
};
const ANY_BOOLEAN = 'all';
const BOOLEAN_OPTIONS = [
	{ value: ANY_BOOLEAN, label: 'Any' },
	{ value: 'true', label: 'Yes' },
	{ value: 'false', label: 'No' },
];
const CREATED_LABEL = 'Created';
const LAST_EVENT_LABEL = 'Last event';
const LABELS_PLACEHOLDER = 'environment=development\nteam=platform';

const RESOURCE_RANGE_FIELDS = [
	{ key: 'minCpu', label: 'Minimum vCPU', placeholder: 'Min vCPU' },
	{ key: 'maxCpu', label: 'Maximum vCPU', placeholder: 'Max vCPU' },
	{ key: 'minMemory', label: 'Minimum memory in GiB', placeholder: 'Min GiB' },
	{ key: 'maxMemory', label: 'Maximum memory in GiB', placeholder: 'Max GiB' },
	{ key: 'minDisk', label: 'Minimum disk in GiB', placeholder: 'Min disk' },
	{ key: 'maxDisk', label: 'Maximum disk in GiB', placeholder: 'Max disk' },
] as const;

type DateField =
	| 'createdAtAfter'
	| 'createdAtBefore'
	| 'lastEventAfter'
	| 'lastEventBefore';

function isSandboxState(value: string): value is WorkloadState {
	return STATE_VALUES.has(value);
}

function booleanFilterValue(value: boolean | undefined): string {
	if (value === undefined) return ANY_BOOLEAN;
	return String(value);
}

function parseBooleanFilter(value: string): boolean | undefined {
	if (value === 'true') return true;
	if (value === 'false') return false;
	return undefined;
}
</script>

<script lang="ts">
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import { createQuery } from '@tanstack/svelte-query';
import { Collapsible } from 'bits-ui';
import { machineLocationsQueryOptions } from '#lib/api/locations.ts';
import { allSnapshotsQueryOptions } from '#lib/api/snapshots.ts';
import { FIELD_ERROR_CLASS } from '#lib/components/form/field-layout.ts';
import ResourceFilterField from '#lib/components/resource/filter/resource-filter-field.svelte';
import ResourceFilterPanel, {
	type ResourceQuickFilterField,
} from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceFilterToggle from '#lib/components/resource/filter/resource-filter-toggle.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import {
	MENU_ROW_BASE_CLASS,
	MENU_ROW_SIZES,
} from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import { EnvironmentTargets } from '#lib/features/environments/state/environment-targets.svelte.ts';
import { locationOptions } from '#lib/features/locations/lib/location-format.ts';
import { OUTSIDE_PROJECTS_LABEL } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	clearedSandboxParams,
	hasActiveMoreFilters,
	hasActiveSandboxFilters,
	parseLabelFilter,
	SANDBOX_FILTER_KEYS,
	type SandboxListValues,
	type SandboxTextFilterKey,
	SandboxView,
	sandboxListSchema,
} from '#lib/features/sandboxes/lib/sandbox-list-schema.ts';
import {
	SearchParams,
	type SearchParamText,
} from '#lib/routing/search-params.svelte.ts';
import { cn } from '#lib/utils/utils.ts';

const labelErrorId = $props.id();
const params = new SearchParams(sandboxListSchema);
const labelError = $derived(parseLabelFilter(params.current.labels).error);
const text = (key: SandboxTextFilterKey): SearchParamText =>
	params.text(key, { clears: ['cursor'] });
const texts = {
	minCpu: text('minCpu'),
	maxCpu: text('maxCpu'),
	minMemory: text('minMemory'),
	maxMemory: text('maxMemory'),
	minDisk: text('minDisk'),
	maxDisk: text('maxDisk'),
	createdAtAfter: text('createdAtAfter'),
	createdAtBefore: text('createdAtBefore'),
	lastEventAfter: text('lastEventAfter'),
	lastEventBefore: text('lastEventBefore'),
	labels: text('labels'),
};

const snapshotsQuery = createQuery(() => allSnapshotsQueryOptions());
const locationsQuery = createQuery(() => machineLocationsQueryOptions());

const targets = new EnvironmentTargets(() => ({
	projectId: params.current.project ?? '',
}));

let moreOpen = $state(hasActiveMoreFilters(params.current));

const snapshotOptions = $derived(
	(snapshotsQuery.data ?? []).map((snapshot) => ({
		value: snapshot.name,
		label: snapshot.name,
	}))
);
const locationFilterOptions = $derived(
	locationOptions(locationsQuery.data?.continents ?? [])
);
const quickFields = $derived<ResourceQuickFilterField[]>([
	{
		id: 'state',
		label: 'Status',
		options: STATE_OPTIONS,
		values: params.current.state,
		onChange: (values) =>
			filter({
				state: values.filter(isSandboxState),
				view: SandboxView.All,
			}),
	},
	{
		id: 'location',
		label: 'Location',
		options: locationFilterOptions,
		values: params.current.location,
		onChange: (location) => filter({ location }),
	},
]);

function filterProject(value: string): void {
	const outside = value === OUTSIDE_PROJECTS;
	filter({
		project: outside ? undefined : value || undefined,
		environment: undefined,
		outside: outside || undefined,
	});
}

function filter(patch: Partial<SandboxListValues>): void {
	void params.update({ ...patch, cursor: undefined });
}
</script>

{#snippet dateRange(label: string, after: DateField, before: DateField)}
	<div class="grid gap-2">
		<ChipInput
			aria-label={`${label} after`}
			type="datetime-local"
			bind:value={texts[after].value}
		/>
		<ChipInput
			aria-label={`${label} before`}
			type="datetime-local"
			bind:value={texts[before].value}
		/>
	</div>
{/snippet}

<ResourceFilterPanel {quickFields}>
	{#if targets.available}
		<ResourceFilterField label="Project">
			<ChipDropdown
				searchable
				fullWidth
				align="start"
				aria-label="Filter by project"
				options={[...PROJECT_OPTIONS, ...targets.projects]}
				value={params.current.outside
					? OUTSIDE_PROJECTS
					: (params.current.project ?? ANY_PROJECT)}
				onChange={filterProject}
			/>
		</ResourceFilterField>
		{#if params.current.project}
			<ResourceFilterField label="Environment">
				<ChipDropdown
					searchable
					fullWidth
					align="start"
					aria-label="Filter by environment"
					options={[ANY_ENVIRONMENT_OPTION, ...targets.environments]}
					value={params.current.environment ?? ANY_ENVIRONMENT}
					onChange={(value: string) =>
						filter({ environment: value || undefined })}
				/>
			</ResourceFilterField>
		{/if}
	{/if}
	<Collapsible.Root bind:open={moreOpen} class="flex flex-col gap-3">
		<div class="-mx-2 flex flex-col">
			<Collapsible.Trigger
				class={cn(
					MENU_ROW_BASE_CLASS,
					MENU_ROW_SIZES.md,
					'w-full hover-hover:bg-surface-hover focus-visible:bg-surface-hover'
				)}
			>
				<span>More filters</span>
				<ChevronRight
					class={cn(
						'ml-auto transition-transform duration-(--motion-quick)',
						moreOpen && 'rotate-90'
					)}
				/>
			</Collapsible.Trigger>
		</div>
		<Collapsible.Content class="flex flex-col gap-3">
			<ResourceFilterField label="Snapshot">
				<ChipDropdown
					multiple
					searchable
					fullWidth
					align="start"
					aria-label="Filter by snapshot"
					options={snapshotOptions}
					value={params.current.snapshot}
					onChange={(snapshot) => filter({ snapshot })}
				/>
			</ResourceFilterField>
			<ResourceFilterField label="Recoverable">
				<ChipDropdown
					fullWidth
					align="start"
					aria-label="Filter by recoverability"
					options={BOOLEAN_OPTIONS}
					value={booleanFilterValue(params.current.recoverable)}
					onChange={(value: string) =>
						filter({ recoverable: parseBooleanFilter(value) })}
				/>
			</ResourceFilterField>
			<ResourceFilterField label="Resources">
				<div class="grid grid-cols-2 gap-2">
					{#each RESOURCE_RANGE_FIELDS as field (field.key)}
						<ChipInput
							aria-label={field.label}
							min={MINIMUM_SANDBOX_RESOURCE_FILTER}
							type="number"
							placeholder={field.placeholder}
							bind:value={texts[field.key].value}
						/>
					{/each}
				</div>
			</ResourceFilterField>
			<ResourceFilterField label={CREATED_LABEL}>
				{@render dateRange(CREATED_LABEL, 'createdAtAfter', 'createdAtBefore')}
			</ResourceFilterField>
			<ResourceFilterField label={LAST_EVENT_LABEL}>
				{@render dateRange(
					LAST_EVENT_LABEL,
					'lastEventAfter',
					'lastEventBefore'
				)}
			</ResourceFilterField>
			<ResourceFilterField label="Labels">
				<ChipTextarea
					aria-label="Filter by labels"
					placeholder={LABELS_PLACEHOLDER}
					bind:value={texts.labels.value}
					error={labelError !== null}
					aria-describedby={labelError ? labelErrorId : undefined}
				/>
				{#if labelError}
					<p id={labelErrorId} class={FIELD_ERROR_CLASS} role="alert">
						{labelError}
					</p>
				{/if}
			</ResourceFilterField>
			<ResourceFilterToggle
				label="Include errored deletions"
				checked={params.current.includeErroredDeleted}
				onCheckedChange={(includeErroredDeleted) =>
					filter({ includeErroredDeleted })}
			/>
		</Collapsible.Content>
	</Collapsible.Root>
	{#if hasActiveSandboxFilters(params.current)}
		<button
			type="button"
			class="flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-(--text-secondary) text-xs transition-colors duration-(--motion-quick) hover-hover:bg-surface-hover"
			onclick={() =>
				void params.update(clearedSandboxParams(SANDBOX_FILTER_KEYS))}
		>
			Clear all filters
		</button>
	{/if}
</ResourceFilterPanel>
