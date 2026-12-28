/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ConsentBannerSource } from '../legal-document.schema';

export const CONSENT_BANNER: ConsentBannerSource = {
	"metadata": {
		"version": "2026-12-24",
		"title": "Cookies",
		"privacyLinkLabel": "Privacy policy",
		"acceptLabel": "Accept",
		"declineLabel": "Decline"
	},
	"text": "We use essential cookies to keep you signed in. With your permission, we use PostHog analytics, hosted in the United States, to see which pages and features are used so we can improve Snapflow.",
	"sha256": "b7ca973a2e2a1ffa37fc99017c16d2c7a5c223d80b72dbbfcfa97e59938dc139"
};
