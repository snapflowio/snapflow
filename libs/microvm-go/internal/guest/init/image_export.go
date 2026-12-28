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

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/rootfsexport"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	imageExportRoot             = "/export"
	imageExportOverlayFlags     = syscall.MS_RDONLY | syscall.MS_NOSUID | syscall.MS_NODEV | syscall.MS_NOEXEC
	machineTeardownPollInterval = time.Hour
	exportedImageIndex          = 0
)

func runImageExport(bootStarted time.Time, cfg *guestconfig.Boot) error {
	if err := runBootPhase(bootStarted, bootPhaseRootFilesystem, func() error { return mountImageExportRoot(cfg.ExportContainer) }); err != nil {
		return err
	}
	listener, err := guestcontrol.Listen(rootfsexport.Port)
	if err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseImageExport, func() error {
		return rootfsexport.Serve(listener, imageExportRoot)
	}); err != nil {
		logging.Log("export root filesystem: %v", err)
	}
	awaitMachineTeardown()
	return nil
}

func awaitMachineTeardown() {
	for {
		time.Sleep(machineTeardownPollInterval)
	}
}

func mountImageExportRoot(container string) error {
	if err := guest.ValidateContainerName(container); err != nil {
		return fmt.Errorf("resolve the exported container: %w", err)
	}
	if err := mountPodOverlay(imageExportOverlayFlags); err != nil {
		return err
	}
	paths := containerPaths{name: container}
	device, err := resolveDisk(guestconfig.ImageDiskSerial(exportedImageIndex), rootDeviceWaitTimeout)
	if err != nil {
		return fmt.Errorf("wait for the exported image disk: %w", err)
	}
	if err := os.MkdirAll(paths.lower(), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create %s: %w", paths.lower(), err)
	}
	if err := mount(device, paths.lower(), "erofs", mountReadOnly, ""); err != nil {
		return fmt.Errorf("mount the exported image: %w", err)
	}
	if err := os.MkdirAll(imageExportRoot, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create %s: %w", imageExportRoot, err)
	}
	options := fmt.Sprintf("lowerdir=%s:%s", paths.upper(), paths.lower())
	if err := mount("overlay", imageExportRoot, "overlay", imageExportOverlayFlags, options); err != nil {
		return fmt.Errorf("mount read-only merged overlay: %w", err)
	}
	return nil
}
