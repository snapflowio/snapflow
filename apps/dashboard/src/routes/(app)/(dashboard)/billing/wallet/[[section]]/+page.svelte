<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import BillingWalletView from '#lib/features/billing/components/wallet/billing-wallet-view.svelte';
import type { PageProps } from './$types';

let { data }: PageProps = $props();
</script>

<BillingWalletView section={data.section} />
