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

//go:build linux

package guestinit

import (
	"errors"
	"fmt"
	"io/fs"
	"os"

	"github.com/mdlayher/vsock"
	"github.com/snapflowio/microvm-go/internal/guest/net"
)

const hypervBusPath = "/sys/bus/vmbus"

func announceReadiness() error {
	if _, err := os.Stat(hypervBusPath); errors.Is(err, fs.ErrNotExist) {
		return nil
	} else if err != nil {
		return fmt.Errorf("look for the Hyper-V bus: %w", err)
	}
	connection, err := vsock.Dial(vsock.Host, guestnet.ReadyPort, nil)
	if err != nil {
		return fmt.Errorf("announce readiness to the host: %w", err)
	}
	return connection.Close()
}
