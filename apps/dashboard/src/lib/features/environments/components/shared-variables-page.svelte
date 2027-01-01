<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EnvReferenceSources } from '#lib/components/env-editor/env-completion.ts';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import type { StoredTextQuery } from '#lib/features/services/state/stored-text.svelte.ts';

interface SharedVariablesPageProps {
	title: string;
	breadcrumbs: readonly ResourceCrumb[];
	description: string;
	reference: string;
	query: ViewedQuery & StoredTextQuery;
	value: string | null | undefined;
	references?: EnvReferenceSources;
	canWrite: boolean;
	onSave: (env: string, expectedEnv: string) => Promise<unknown>;
}

const VARIABLES_TAB = 'variables';
const VARIABLES_LABEL = 'Variables';
const REFERENCE_DESCRIPTION =
	'Use this syntax in service environments to read these variables.';
const NO_READ_ACCESS_TITLE = 'You cannot view these variables';
const NO_READ_ACCESS_DESCRIPTION =
	'Reading environment variables needs the env_vars read permission.';
const NO_REFERENCES: EnvReferenceSources = {};
</script>

<script lang="ts">
import { EnvEditorState } from '#lib/components/env-editor/env-editor.svelte.ts';
import EnvReferences from '#lib/components/env-editor/env-references.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import {
	PAGE_BODY_SCROLL_CLASS,
	PAGE_FILL_COLUMN_CLASS,
} from '#lib/components/page/page-layout.ts';
import Resource from '#lib/components/resource/resource.svelte';
import ResourceHeader from '#lib/components/resource/resource-header.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import EnvCard from '#lib/features/services/components/env/env-card.svelte';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';
import type { ServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';
import { StoredText } from '#lib/features/services/state/stored-text.svelte.ts';

let {
	title,
	breadcrumbs,
	description,
	reference,
	query,
	value,
	references = NO_REFERENCES,
	canWrite,
	onSave,
}: SharedVariablesPageProps = $props();

const saved = $derived(value ?? '');
const state = new EnvEditorState({
	baseline: () => saved,
	readOnly: () => !canWrite || typeof value !== 'string',
	onSave: (env) => text.save(env, onSave),
});
const text: StoredText = new StoredText({
	query: { refetch: (options) => query.refetch(options) },
	stored: () => saved,
	draft: () => state.value,
	reset: state.discard,
});
const editor: ServiceEnvEditor = Object.assign(state, { text });

useUnsavedChanges(() => ({ dirty: editor.dirty, discard: editor.discard }));
</script>

<svelte:head>
	<title>{title} · Snapflow</title>
</svelte:head>

<Resource>
	<ResourceHeader {breadcrumbs} />
	<div class={PAGE_BODY_SCROLL_CLASS} {@attach keyboardScroll}>
		<div class={PAGE_FILL_COLUMN_CLASS}>
			{#if value === undefined}
				<QueryFeedbackState
					{query}
					errorMessage="Couldn't load the variables"
					loadingMessage="Loading the variables"
				/>
			{:else}
				{#if query.isError}
					<RefreshNotice retrying={query.isFetching} onRetry={query.refetch} />
				{/if}
				{#if value === null}
					<Notice
						tone="warning"
						title={NO_READ_ACCESS_TITLE}
						description={NO_READ_ACCESS_DESCRIPTION}
					/>
				{:else}
					<EnvCard
						{title}
						tabs={[
							{
								value: VARIABLES_TAB,
								label: VARIABLES_LABEL,
								description,
								note: APPLIES_ON_DEPLOY_NOTE,
								editor,
							},
						]}
						{references}
					>
						{#snippet children(active)}
							<EnvReferences
								editor={active}
								{reference}
								referenceDescription={REFERENCE_DESCRIPTION}
								sources={references}
							/>
						{/snippet}
					</EnvCard>
				{/if}
			{/if}
		</div>
	</div>
</Resource>
