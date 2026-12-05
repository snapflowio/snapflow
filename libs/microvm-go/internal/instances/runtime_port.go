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

package instances

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network"
)

func (m *Manager) DialRuntimePort(
	ctx context.Context,
	instanceID string,
	target microvm.PortTarget,
) (net.Conn, error) {
	if err := target.Validate(); err != nil {
		return nil, err
	}
	guard, err := m.lifecycle.ReadLock(ctx, instanceID)
	if err != nil {
		return nil, fmt.Errorf("acquire instance lifecycle read lock: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, microvm.Errorf(microvm.CodeNotFound, operationDialPort, "instance %s not found", instanceID)
		}
		return nil, err
	}
	if metadata.Network == nil || strings.TrimSpace(metadata.VsockSocket) == "" {
		return nil, microvm.Errorf(
			microvm.CodeUnavailable,
			operationDialPort,
			"runtime network is unavailable until the microVM is running",
		)
	}
	return m.networks.DialGuest(ctx, network.Allocation(*metadata.Network), string(target.Protocol), int(target.Port))
}
