<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import OrganizationPermissionGate from '#lib/features/organizations/components/organization-permission-gate.svelte';
import ServicesOverview from '#lib/features/overview/components/services-overview.svelte';
</script>

<svelte:head>
	<title>Services · Snapflow</title>
</svelte:head>

<OrganizationPermissionGate
	label="services"
	title="Services"
	permission={{ services: ['read'] }}
>
	<ServicesOverview />
</OrganizationPermissionGate>
