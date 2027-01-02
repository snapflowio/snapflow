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
	"context"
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
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/pod"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
)

const (
	imageExportRoot             = "/export"
	imageExportOverlayFlags     = syscall.MS_RDONLY | syscall.MS_NOSUID | syscall.MS_NODEV | syscall.MS_NOEXEC
	machineTeardownPollInterval = time.Hour
	exportedImageIndex          = 0
	overlayUserXattrOption      = ",userxattr"
)

func runImageExport(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	if err := report.RunBootPhase(bootStarted, report.BootPhaseRootFilesystem, func() error { return mountImageExportRoot(platform, cfg.ExportContainer) }); err != nil {
		return err
	}
	listener, err := guestcontrol.Listen(platform, rootfsexport.Port)
	if err != nil {
		return err
	}
	if err := report.RunBootPhase(bootStarted, report.BootPhaseImageExport, func() error {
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

func mountImageExportRoot(platform guestconfig.Platform, container string) error {
	if err := guest.ValidateContainerName(container); err != nil {
		return fmt.Errorf("resolve the exported container: %w", err)
	}
	if err := mounts.MountPodOverlay(platform, imageExportOverlayFlags); err != nil {
		return err
	}
	paths := pod.ContainerPaths{Name: container}
	if err := os.MkdirAll(paths.Lower(), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create %s: %w", paths.Lower(), err)
	}
	if err := mounts.MountDisk(context.Background(), platform, mounts.DiskMount{
		Serial: guestconfig.ImageDiskSerial(exportedImageIndex), Target: paths.Lower(), Filesystem: string(guest.FilesystemEROFS),
		Flags: mounts.MountReadOnly, Timeout: mounts.RootDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the exported image: %w", err)
	}
	if err := os.MkdirAll(imageExportRoot, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create %s: %w", imageExportRoot, err)
	}
	options := fmt.Sprintf("lowerdir=%s:%s", paths.Upper(), paths.Lower())
	if platform.HostProvided {
		options += overlayUserXattrOption
	}
	if err := mounts.Mount("overlay", imageExportRoot, "overlay", imageExportOverlayFlags, options); err != nil {
		return fmt.Errorf("mount read-only merged overlay: %w", err)
	}
	return nil
}
