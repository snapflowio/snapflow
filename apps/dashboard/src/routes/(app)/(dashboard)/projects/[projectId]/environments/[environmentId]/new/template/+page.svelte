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
import TemplateGalleryView from '#lib/features/templates/components/template-gallery-view.svelte';
import { TEMPLATE_READ_PERMISSION } from '#lib/features/templates/lib/template-gallery.ts';
import type { PageProps } from './$types';

let { params }: PageProps = $props();
</script>

<OrganizationPermissionGate
	label="templates"
	title="Templates"
	permission={TEMPLATE_READ_PERMISSION}
>
	<TemplateGalleryView
		projectId={params.projectId}
		environmentId={params.environmentId}
	/>
</OrganizationPermissionGate>
