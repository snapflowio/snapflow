// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"errors"
	"fmt"
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
)

const (
	isolationFilename    = "isolation.json"
	isolationFileMode    = 0o600
	maximumIsolationSize = 1024
)

var ErrHoldsVirtualMachines = errors.New("this machine still holds workloads or volumes made for virtual machines, " +
	"which container isolation cannot run; turn nested virtualization back on to keep them")

type isolationConsent struct {
	AcceptsContainers bool `json:"acceptsContainers"`
}

func AcceptContainers(stateDirectory, dataDirectory string) error {
	isolation, err := engine.SelectIsolation(dataDirectory, true)
	if err != nil {
		return fmt.Errorf("select the isolation of this machine: %w", err)
	}
	if isolation != microvm.IsolationGVisor {
		return ErrHoldsVirtualMachines
	}
	consent := isolationConsent{AcceptsContainers: true}
	if err := WriteJSONFile(filepath.Join(stateDirectory, isolationFilename), consent, directoryMode, isolationFileMode); err != nil {
		return fmt.Errorf("save the accepted isolation: %w", err)
	}
	return nil
}

func SelectIsolation(stateDirectory, dataDirectory string) (microvm.Isolation, error) {
	var consent isolationConsent
	if _, err := ReadJSONFile(filepath.Join(stateDirectory, isolationFilename), maximumIsolationSize, &consent); err != nil {
		return "", fmt.Errorf("load the accepted isolation: %w", err)
	}
	isolation, err := engine.SelectIsolation(dataDirectory, consent.AcceptsContainers)
	if err != nil {
		return "", fmt.Errorf("select the isolation of this machine: %w", err)
	}
	return isolation, nil
}
