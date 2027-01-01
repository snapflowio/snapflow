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

package vmm

import (
	"context"
	"errors"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail"
)

const (
	SerialConsole          = "ttyS0"
	FreezeRenewalsPerLease = 3
)

var ErrFreezeLapsed = errors.New("the disks were thawed before the copy ended; the copy may be torn")

type Backend interface {
	Version() string
	Binary(ctx context.Context) (string, error)
	Start(ctx context.Context, config Config) (Process, error)
	Restore(ctx context.Context, config Config, snapshotPath string) (Process, error)
	Monitor(socketPath string) Monitor
	Features() microvm.Features
	Scope() ResourceScope
}

type Monitor interface {
	Info(ctx context.Context) (VMInfo, error)
	Pause(ctx context.Context) error
	Resume(ctx context.Context) error
	Shutdown(ctx context.Context) error
	Snapshot(ctx context.Context, destination string) error
}

type ConfinementInspector interface {
	InspectConfinement(process Process, identity jail.Identity) error
}

type DiskFreezer interface {
	FreezeDisks(process Process, serials []string, lease time.Duration) (DiskFreeze, error)
	ThawDisks(process Process, serials []string) error
}

type DiskFreeze interface {
	Renew() error
	Thaw() error
}
