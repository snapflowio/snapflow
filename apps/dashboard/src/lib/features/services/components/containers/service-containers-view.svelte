<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import ServiceContainersTable from './service-containers-table.svelte';
</script>

<ServicePageFrame page={ServicePage.Containers}>
	<ServiceContainersTable />
</ServicePageFrame>
