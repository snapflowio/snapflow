<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import type { ApiKeyReview } from '#lib/features/organizations/lib/api-key-form.ts';

let { review }: { review: ApiKeyReview } = $props();
</script>

<ModalReviewSection title="Key">
	<KeyValueRow align="end" label="Name" value={review.name} />
	<KeyValueRow align="end" label="Expires after" value={review.expires} />
	<KeyValueRow align="end" label="Projects" value={review.projects} />
	<KeyValueRow align="end" label="Permissions" value={review.permissions} />
</ModalReviewSection>
