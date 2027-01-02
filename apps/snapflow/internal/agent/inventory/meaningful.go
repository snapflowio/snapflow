// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package inventory

import "strings"

const (
	identifierSeparator   = "-"
	emulatedDriveIDPrefix = "drive-"
)

func placeholderIdentifiers() map[string]bool {
	return map[string]bool{
		"to be filled by o.e.m.":               true,
		"default string":                       true,
		"not specified":                        true,
		"not applicable":                       true,
		"system serial number":                 true,
		"none":                                 true,
		"n/a":                                  true,
		"0123456789":                           true,
		"123456789":                            true,
		"03000200-0400-0500-0006-000700080009": true,
	}
}

func meaningful(value string) bool {
	normalized := strings.ToLower(value)
	if value == "" || placeholderIdentifiers()[normalized] || strings.HasPrefix(normalized, emulatedDriveIDPrefix) {
		return false
	}
	characters := strings.ReplaceAll(normalized, identifierSeparator, "")
	return characters != "" && strings.Trim(characters, characters[:1]) != ""
}
