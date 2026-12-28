<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface EnvFileCardProps {
	createEnvFile: boolean;
	description: string;
	warning?: string;
	readOnly: boolean;
	saving: boolean;
	onChange: (createEnvFile: boolean) => void;
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';

let {
	createEnvFile,
	description,
	warning,
	readOnly,
	saving,
	onChange,
}: EnvFileCardProps = $props();
function setCreated(checked: boolean): void {
	if (!saving) onChange(checked);
}
</script>

<SectionCard
	title="Environment file"
	body="flush"
	footerNote={APPLIES_ON_DEPLOY_NOTE}
>
	<SettingsRows>
		<SettingsRow label="Create environment file" {description} layout="toggle">
			{#snippet control(id)}
				<Switch
					{id}
					bind:checked={() => createEnvFile, setCreated}
					aria-busy={saving}
					disabled={readOnly}
				/>
			{/snippet}
		</SettingsRow>
		{#if warning && createEnvFile}
			<SettingsNote>
				<Notice tone="warning" title={warning} />
			</SettingsNote>
		{/if}
	</SettingsRows>
</SectionCard>
