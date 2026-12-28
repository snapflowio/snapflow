/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { writeFileSync } from 'node:fs';
import { render } from 'react-email';
import {
	ALERT_EMAIL_WEBSITE_SCHEME,
	alertmanagerTemplateFile,
} from './infra/email/constants/alert-email.constants';
import { AlertEmail } from './infra/email/templates/alert-email';

const SCRIPT_ARGUMENTS_START = 2;

const [publicDomain, outputPath] = process.argv.slice(SCRIPT_ARGUMENTS_START);
if (!publicDomain || !outputPath) {
	throw new Error('Pass the public site domain and the output path');
}

const html = await render(
	AlertEmail({
		brand: { websiteUrl: `${ALERT_EMAIL_WEBSITE_SCHEME}${publicDomain}` },
	})
);
writeFileSync(outputPath, alertmanagerTemplateFile(html));
console.log(`Alertmanager email template written to ${outputPath}`);
