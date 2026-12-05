// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"fmt"

	sdbus "github.com/coreos/go-systemd/v22/dbus"
)

const (
	snapflowdUnit            = "snapflow.service"
	snapflowdDevelopmentUnit = "snapflow-development.service"
	activeStateProperty      = "ActiveState"
	inactiveState            = "inactive"
	failedState              = "failed"
)

func refuseActiveSnapflowd(ctx context.Context) error {
	connection, err := sdbus.NewSystemConnectionContext(ctx)
	if err != nil {
		return fmt.Errorf("connect to systemd: %w", err)
	}
	defer connection.Close()
	for _, unit := range []string{snapflowdUnit, snapflowdDevelopmentUnit} {
		if err := refuseActiveUnit(ctx, connection, unit); err != nil {
			return err
		}
	}
	return nil
}

func refuseActiveUnit(ctx context.Context, connection *sdbus.Conn, unit string) error {
	property, err := connection.GetUnitPropertyContext(ctx, unit, activeStateProperty)
	if err != nil {
		return fmt.Errorf("read the %s state: %w", unit, err)
	}
	state, ok := property.Value.Value().(string)
	if !ok {
		return fmt.Errorf("read the %s state: unexpected %s value %v", unit, activeStateProperty, property.Value)
	}
	if state != inactiveState && state != failedState {
		return fmt.Errorf("refusing to run while %s is %s: both would share the systemd slice, nftables tables and network slots; stop it first", unit, state)
	}
	return nil
}
