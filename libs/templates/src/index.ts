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

import { activepieces } from '../catalog/activepieces/manifest.js';
import { actualBudget } from '../catalog/actual-budget/manifest.js';
import { anythingllm } from '../catalog/anythingllm/manifest.js';
import { audiobookshelf } from '../catalog/audiobookshelf/manifest.js';
import { changedetection } from '../catalog/changedetection/manifest.js';
import { codeServer } from '../catalog/code-server/manifest.js';
import { factorio } from '../catalog/factorio/manifest.js';
import { forgejo } from '../catalog/forgejo/manifest.js';
import { grafana } from '../catalog/grafana/manifest.js';
import { healthchecks } from '../catalog/healthchecks/manifest.js';
import { immich } from '../catalog/immich/manifest.js';
import { jellyfin } from '../catalog/jellyfin/manifest.js';
import { jupyter } from '../catalog/jupyter/manifest.js';
import { langflow } from '../catalog/langflow/manifest.js';
import { libretranslate } from '../catalog/libretranslate/manifest.js';
import { mailpit } from '../catalog/mailpit/manifest.js';
import { mariadb } from '../catalog/mariadb/manifest.js';
import { meilisearch } from '../catalog/meilisearch/manifest.js';
import { memos } from '../catalog/memos/manifest.js';
import { minecraftBedrock } from '../catalog/minecraft-bedrock/manifest.js';
import { minecraftJava } from '../catalog/minecraft-java/manifest.js';
import { navidrome } from '../catalog/navidrome/manifest.js';
import { nextcloud } from '../catalog/nextcloud/manifest.js';
import { ntfy } from '../catalog/ntfy/manifest.js';
import { ollamaOpenWebui } from '../catalog/ollama-open-webui/manifest.js';
import { openWebui } from '../catalog/open-webui/manifest.js';
import { palworld } from '../catalog/palworld/manifest.js';
import { paperlessNgx } from '../catalog/paperless-ngx/manifest.js';
import { pgadmin } from '../catalog/pgadmin/manifest.js';
import { pocketbase } from '../catalog/pocketbase/manifest.js';
import { postgres } from '../catalog/postgres/manifest.js';
import { qdrant } from '../catalog/qdrant/manifest.js';
import { rustfs } from '../catalog/rustfs/manifest.js';
import { searxng } from '../catalog/searxng/manifest.js';
import { terraria } from '../catalog/terraria/manifest.js';
import { trilium } from '../catalog/trilium/manifest.js';
import { umami } from '../catalog/umami/manifest.js';
import { uptimeKuma } from '../catalog/uptime-kuma/manifest.js';
import { valheim } from '../catalog/valheim/manifest.js';
import { valkey } from '../catalog/valkey/manifest.js';
import { vaultwarden } from '../catalog/vaultwarden/manifest.js';
import { vikunja } from '../catalog/vikunja/manifest.js';
import type { TemplateSource } from './template-definition.types.js';

export {
	defineTemplate,
	parseTemplateCatalog,
} from './define-template.js';
export type {
	TemplateDefinition,
	TemplateExposureDefinition,
	TemplateSource,
} from './template-definition.types.js';

export const templateSources: readonly TemplateSource[] = [
	activepieces,
	actualBudget,
	anythingllm,
	audiobookshelf,
	changedetection,
	codeServer,
	factorio,
	forgejo,
	grafana,
	healthchecks,
	immich,
	jellyfin,
	jupyter,
	langflow,
	libretranslate,
	mailpit,
	mariadb,
	meilisearch,
	memos,
	minecraftBedrock,
	minecraftJava,
	navidrome,
	nextcloud,
	ntfy,
	ollamaOpenWebui,
	openWebui,
	palworld,
	paperlessNgx,
	pgadmin,
	pocketbase,
	postgres,
	qdrant,
	rustfs,
	searxng,
	terraria,
	trilium,
	umami,
	uptimeKuma,
	valheim,
	valkey,
	vaultwarden,
	vikunja,
];
