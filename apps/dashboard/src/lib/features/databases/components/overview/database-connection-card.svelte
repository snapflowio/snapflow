<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { type Database, DatabaseEngine, SqldNode } from '@snapflow/api-client';
import { LIBSQL_PORTS } from '@snapflow/schemas/database/constants/database-engine.constants';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface DatabaseConnectionCardProps {
	database: Database;
	service: ServiceDetail;
}

interface ConnectionDetail {
	label: string;
	value: string;
}

const AUDIT_NOTE = 'Showing or copying a URL is recorded in the audit log.';
const NOT_ROUTED =
	'The public address is ready once the database runs. Try again in a moment.';

function libsqlPorts({ engine, sqldNode }: Database): ConnectionDetail[] {
	if (engine !== DatabaseEngine.Libsql) return [];
	const admin = { label: 'Admin port', value: String(LIBSQL_PORTS.ADMIN) };
	return sqldNode === SqldNode.Primary
		? [{ label: 'Replication port', value: String(LIBSQL_PORTS.GRPC) }, admin]
		: [admin];
}

function connectionDetails(database: Database): ConnectionDetail[] {
	const { appName, internalPort, databaseUser, databaseName } = database;
	return [
		{ label: 'Host', value: appName },
		{ label: 'Port', value: String(internalPort) },
		{ label: 'User', value: databaseUser },
		...(databaseName ? [{ label: 'Database', value: databaseName }] : []),
		...libsqlPorts(database),
	];
}
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import CopyIdChip from '#lib/components/page/copy-id-chip.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { CredentialsSource } from '#lib/features/databases/state/credentials-source.svelte.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import CredentialField from '../credentials/credential-field.svelte';
import CredentialsHiddenNotice from '../credentials/credentials-hidden-notice.svelte';

let { database, service }: DatabaseConnectionCardProps = $props();

const source = new CredentialsSource(() => database.id);
</script>

{#snippet actions()}
	<Chip
		size="compact"
		variant="secondary"
		href={servicePageHref(
			database,
			service.projectId,
			ServicePage.ExternalAccess
		)}
	>
		Manage external access
	</Chip>
{/snippet}

<SectionCard
	title="Connection"
	description="Services in the same environment connect with the internal address."
	footerNote={service.canReadEnv ? AUDIT_NOTE : undefined}
	{actions}
>
	<StatGroup
		variant="plain"
		columns={statColumns(connectionDetails(database).length)}
		label="Connection details"
	>
		{#each connectionDetails(database) as { label, value } (label)}
			<Stat size="sm" {label}>
				<CopyIdChip
					{value}
					label={`Copy ${label.toLowerCase()}`}
					class="-ml-3 max-w-full"
				/>
			</Stat>
		{/each}
	</StatGroup>
	{#if service.canReadEnv}
		<CredentialField
			label="Internal URL"
			{source}
			select={({ internal }) => internal.url}
		/>
		{#if database.externalPort !== null}
			<CredentialField
				label="External URL"
				{source}
				select={({ external }) => external?.url ?? null}
				missing={NOT_ROUTED}
			/>
		{/if}
	{:else}
		<CredentialsHiddenNotice />
	{/if}
	{#if database.externalPort === null}
		<p
			class="rounded-xl border border-border border-dashed px-4 py-3 text-(--text-muted) text-sm"
		>
			This database can't be reached from the internet.
		</p>
	{/if}
</SectionCard>
