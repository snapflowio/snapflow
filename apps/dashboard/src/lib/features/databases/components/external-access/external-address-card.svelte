<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database } from '@snapflow/api-client';

const NOT_ROUTED =
	'The address is ready once the database runs. Try again in a moment.';
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { CredentialsSource } from '#lib/features/databases/state/credentials-source.svelte.ts';
import CredentialField from '../credentials/credential-field.svelte';

let { database }: { database: Database } = $props();

const source = new CredentialsSource(() => database.id);
</script>

<SectionCard
	title="External address"
	description="Connect from your computer or another provider with this URL."
	footerNote="Showing or copying the URL is recorded in the audit log."
	body="flush"
>
	<SettingsRows>
		<CredentialField
			label="External URL"
			{source}
			select={({ external }) => external?.url ?? null}
			missing={NOT_ROUTED}
			layout="stacked"
		/>
	</SettingsRows>
</SectionCard>
