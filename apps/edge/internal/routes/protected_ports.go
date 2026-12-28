// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package routes

import "github.com/google/uuid"

const (
	terminalPort uint16 = 22_222
	toolboxPort  uint16 = 2_280
	desktopPort  uint16 = 6_080
)

func requiresProtectedHTTP(route Base) bool {
	switch route.TargetPort {
	case terminalPort, toolboxPort:
		return true
	case desktopPort:
		return route.ServiceID == uuid.Nil
	default:
		return false
	}
}
