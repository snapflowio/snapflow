// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

const (
	ServiceUnit     = "Snapflow"
	UpdateTimerUnit = `\Snapflow\Update`

	serviceDescription = "Runs and connects this machine's Snapflow workloads"
	profileFlag        = "--profile"
	productionProfile  = "production"
	daemonCommand      = "daemon"
	updateCommand      = "update"
	uninstallCommand   = "uninstall"
	scheduledFlag      = "--scheduled"
)

func WorkloadUnits() []string {
	return nil
}
