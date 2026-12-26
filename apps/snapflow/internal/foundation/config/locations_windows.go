// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package config

import (
	"fmt"
	"path/filepath"

	"golang.org/x/sys/windows"
)

const (
	productionFolder  = "Snapflow"
	developmentFolder = "Snapflow Development"
	releaseFolder     = "releases"
	runtimeFolder     = "run"
	machineFolder     = "machine"
	workloadFolder    = "workloads"
)

type hostLocations struct{}

var _ platformLocations = hostLocations{}

func (hostLocations) development() (Locations, error) {
	return programDataLocations(developmentFolder)
}

func (hostLocations) production() (Locations, error) {
	return programDataLocations(productionFolder)
}

func programDataLocations(folder string) (Locations, error) {
	programs, err := windows.KnownFolderPath(windows.FOLDERID_ProgramFiles, windows.KF_FLAG_DEFAULT)
	if err != nil {
		return Locations{}, fmt.Errorf("locate the Program Files folder: %w", err)
	}
	data, err := windows.KnownFolderPath(windows.FOLDERID_ProgramData, windows.KF_FLAG_DEFAULT)
	if err != nil {
		return Locations{}, fmt.Errorf("locate the ProgramData folder: %w", err)
	}
	root := filepath.Join(data, folder)
	return Locations{
		InstallationRoot: filepath.Join(programs, folder),
		ReleaseStateRoot: filepath.Join(root, releaseFolder),
		RuntimeRoot:      filepath.Join(root, runtimeFolder),
		MachineStateRoot: filepath.Join(root, machineFolder),
		WorkloadDataRoot: filepath.Join(root, workloadFolder),
	}, nil
}
