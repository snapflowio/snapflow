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
	"fmt"
	"os"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/rootfsexport"
)

const (
	imageExportRoot             = "/export"
	imageExportOverlayFlags     = syscall.MS_RDONLY | syscall.MS_NOSUID | syscall.MS_NODEV | syscall.MS_NOEXEC
	machineTeardownPollInterval = time.Hour
)

func runImageExport(bootStarted time.Time) error {
	if err := runBootPhase(bootStarted, bootPhaseRootFilesystem, mountImageExportRoot); err != nil {
		return err
	}
	listener, err := guestcontrol.Listen(rootfsexport.Port)
	if err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseImageExport, func() error {
		return rootfsexport.Serve(listener, imageExportRoot)
	}); err != nil {
		Log("export root filesystem: %v", err)
	}
	awaitMachineTeardown()
	return nil
}

func awaitMachineTeardown() {
	for {
		time.Sleep(machineTeardownPollInterval)
	}
}

func mountImageExportRoot() error {
	if err := mountRootLayers(imageExportOverlayFlags, ""); err != nil {
		return err
	}
	if err := os.MkdirAll(imageExportRoot, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create %s: %w", imageExportRoot, err)
	}
	options := fmt.Sprintf("lowerdir=%s:%s", overlayUpperDir, lowerDir)
	if err := mount("overlay", imageExportRoot, "overlay", imageExportOverlayFlags, options); err != nil {
		return fmt.Errorf("mount read-only merged overlay: %w", err)
	}
	return nil
}
