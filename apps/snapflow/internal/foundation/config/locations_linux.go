// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package config

import "github.com/snapflowio/common-go/pkg/deployment"

const (
	DevelopmentInstallationRoot = "/opt/snapflow-development"
	DevelopmentReleaseStateRoot = "/var/lib/snapflow/releases-development"
	DevelopmentRuntimeRoot      = "/run/snapflow-development"
	developmentMachineState     = deployment.DevelopmentStateRoot + "/machine-state/snapflow/machine"
	developmentWorkloadData     = "/var/lib/snapflow-development/workloads"

	productionInstallationRoot = "/opt/snapflow"
	productionReleaseStateRoot = "/var/lib/snapflow/releases"
	productionRuntimeRoot      = "/run/snapflow"
	productionMachineState     = "/var/lib/snapflow/machine"
	productionWorkloadData     = "/var/lib/snapflow/workloads"
	productionCommandLink      = "/usr/local/bin/snapflow"
)

type hostLocations struct{}

var _ platformLocations = hostLocations{}

func (hostLocations) development() (Locations, error) {
	return Locations{
		InstallationRoot: DevelopmentInstallationRoot,
		ReleaseStateRoot: DevelopmentReleaseStateRoot,
		RuntimeRoot:      DevelopmentRuntimeRoot,
		MachineStateRoot: developmentMachineState,
		WorkloadDataRoot: developmentWorkloadData,
	}, nil
}

func (hostLocations) production() (Locations, error) {
	return Locations{
		InstallationRoot: productionInstallationRoot,
		ReleaseStateRoot: productionReleaseStateRoot,
		RuntimeRoot:      productionRuntimeRoot,
		MachineStateRoot: productionMachineState,
		WorkloadDataRoot: productionWorkloadData,
		CommandLink:      productionCommandLink,
	}, nil
}
