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

package gpu

import (
	"context"
	"errors"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

const (
	hexPrefix      = "0x"
	nvidiaVendorID = "10de"
)

var ErrInsufficientDevices = errors.New("not enough free GPUs")

type Assignment struct {
	PCIAddress  string `json:"pciAddress"`
	DevicePath  string `json:"devicePath"`
	DriverFiles string `json:"driverFiles,omitempty"`
}

type Request struct {
	Count      int64
	Screen     bool
	LastChoice map[string]struct{}
	Commit     func([]Assignment) error
}

type CleanFunc func(ctx context.Context, assignment Assignment) (fsmaintenance.GPUReport, error)

func normalizePCIAddress(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}
