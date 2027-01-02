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

package access

import (
	"errors"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/instances/locks"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const (
	operationDialPort         = "dial port"
	operationGuestService     = "resolve guest service"
	operationArchiveVolume    = "archive volume"
	operationExec             = "run command"
	operationExtractVolume    = "restore volume"
	operationRestartContainer = "restart container"
	operationSampleAbuse      = "sample abuse"
	operationSamplePod        = "sample pod"
	operationStreamLogs       = "stream logs"
	operationReadInstance     = "read instance"
)

type Config struct {
	Paths     datadir.Layout
	Launcher  *vm.Launcher
	Networks  *network.Manager
	Lifecycle *locks.Coordinator
	Objects   *transfer.Streams
	Features  microvm.Features
}

type Access struct {
	paths     datadir.Layout
	launcher  *vm.Launcher
	networks  *network.Manager
	lifecycle *locks.Coordinator
	objects   *transfer.Streams
	features  microvm.Features
}

func New(config Config) *Access {
	return &Access{
		paths:     config.Paths,
		launcher:  config.Launcher,
		networks:  config.Networks,
		lifecycle: config.Lifecycle,
		objects:   config.Objects,
		features:  config.Features,
	}
}

func (a *Access) read(instanceID, operation string) (instancestore.Record, error) {
	metadata, err := instancestore.Read(a.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return instancestore.Record{}, microvm.Errorf(microvm.CodeNotFound, operation, "instance %s not found", instanceID)
	}
	return metadata, err
}
