<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import ServicePlacementView from '#lib/features/services/components/advanced/service-placement-view.svelte';

const detail = getApplicationDetail();
</script>

<ServicePlacementView {detail} />
