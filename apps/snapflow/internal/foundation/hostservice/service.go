// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import "time"

const (
	activeUnitState       = "active"
	EnabledUnitFileState  = "enabled"
	DisabledUnitFileState = "disabled"
)

type Installation struct {
	Root    string
	Command string
	Version string

	ContainerIsolation bool
}

type UnitState struct {
	ActiveState   string
	SubState      string
	UnitFileState string
}

func (state UnitState) Active() bool {
	return state.ActiveState == activeUnitState
}

type Notifications interface {
	Ready() error
	Stopping() error
	Status(text string) error
	ExtendTimeout(timeout time.Duration) error
	Alive() error
	WatchdogInterval() (time.Duration, error)
}
