/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PRODUCTION_ONLY } from '../../constants/deployment-environment.constants';
import { emailAddressText, text } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const REPRESENTATIVE_GROUP_NOTE =
	'set its name, address and email together or leave all three unset';

export const legalEntityEnvironment = defineEnvironment(
	{
		title: 'Legal entity',
		description:
			'The company that contracts with customers and hosts; receipts, the legal documents, the legal notice page and emails print these values, and an unset value prints nothing',
	},
	{
		LEGAL_ENTITY_NAME: environmentVariable(text().optional(), {
			description:
				'Registered legal name of the company, such as "Snapflow Labs LLC".',
			requiredIn: PRODUCTION_ONLY,
		}),
		LEGAL_ENTITY_FORM: environmentVariable(text().optional(), {
			description: 'Legal form of the company, such as "LLC".',
			requiredIn: PRODUCTION_ONLY,
		}),
		LEGAL_ENTITY_STATE: environmentVariable(text().optional(), {
			description:
				'State of formation; its law and courts govern the Terms for US customers and businesses.',
			requiredIn: PRODUCTION_ONLY,
		}),
		LEGAL_ENTITY_ADDRESS: environmentVariable(text().optional(), {
			description:
				'Registered postal address on one line, such as "1 Main Street, Springfield, IL 62701, United States".',
			requiredIn: PRODUCTION_ONLY,
		}),
		LEGAL_ENTITY_EMAIL: environmentVariable(emailAddressText().optional(), {
			description: 'Legal contact address.',
			requiredIn: PRODUCTION_ONLY,
		}),
		LEGAL_ENTITY_BILLING_EMAIL: environmentVariable(
			emailAddressText().optional(),
			{
				description: 'Billing contact address printed on every receipt.',
				requiredIn: PRODUCTION_ONLY,
			}
		),
		LEGAL_ENTITY_PHONE: environmentVariable(text().optional(), {
			description:
				'Telephone number shown as the second direct contact channel.',
		}),
		LEGAL_ENTITY_REGISTRATION: environmentVariable(text().optional(), {
			description:
				'Company registration number or register entry, shown on the legal notice page.',
		}),
		LEGAL_ENTITY_VAT_ID: environmentVariable(text().optional(), {
			description:
				'EU VAT identification number, printed on receipts and the legal notice page.',
		}),
		LEGAL_ENTITY_UK_VAT_ID: environmentVariable(text().optional(), {
			description: 'UK VAT registration number.',
		}),
		LEGAL_EU_REPRESENTATIVE_NAME: environmentVariable(text().optional(), {
			description: `Name of the representative in the EU; ${REPRESENTATIVE_GROUP_NOTE}.`,
		}),
		LEGAL_EU_REPRESENTATIVE_ADDRESS: environmentVariable(text().optional(), {
			description: 'Postal address of the representative in the EU.',
		}),
		LEGAL_EU_REPRESENTATIVE_EMAIL: environmentVariable(
			emailAddressText().optional(),
			{ description: 'Email address of the representative in the EU.' }
		),
		LEGAL_UK_REPRESENTATIVE_NAME: environmentVariable(text().optional(), {
			description: `Name of the representative in the UK; ${REPRESENTATIVE_GROUP_NOTE}.`,
		}),
		LEGAL_UK_REPRESENTATIVE_ADDRESS: environmentVariable(text().optional(), {
			description: 'Postal address of the representative in the UK.',
		}),
		LEGAL_UK_REPRESENTATIVE_EMAIL: environmentVariable(
			emailAddressText().optional(),
			{ description: 'Email address of the representative in the UK.' }
		),
		LEGAL_DMCA_AGENT_NAME: environmentVariable(text().optional(), {
			description:
				'Name of the designated DMCA agent registered with the US Copyright Office.',
		}),
		LEGAL_DMCA_AGENT_ADDRESS: environmentVariable(text().optional(), {
			description: 'Postal address of the designated DMCA agent.',
		}),
		LEGAL_DMCA_AGENT_EMAIL: environmentVariable(emailAddressText().optional(), {
			description: 'Email address of the designated DMCA agent.',
		}),
		LEGAL_SUBPROCESSOR_RPC_PROVIDER: environmentVariable(text().optional(), {
			description: 'Name of the Base RPC provider listed as a sub-processor.',
		}),
	}
);
