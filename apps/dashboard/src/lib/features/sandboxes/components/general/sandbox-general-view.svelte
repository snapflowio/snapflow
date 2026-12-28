<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import SandboxDeleteSection from './sandbox-delete-section.svelte';
import SandboxIdentityCard from './sandbox-identity-card.svelte';
import SandboxLabelsCard from './sandbox-labels-card.svelte';
import SandboxLifecycleCard from './sandbox-lifecycle-card.svelte';

const detail = getSandboxDetail();
</script>

<SandboxPageFrame page={SandboxPage.General}>
	<SandboxIdentityCard sandbox={detail.sandbox} />
	<SandboxLabelsCard />
	<SandboxLifecycleCard />
	<SandboxDeleteSection />
</SandboxPageFrame>
