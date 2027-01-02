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
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
)

const (
	maintenanceScratchMount  = "/scratch"
	maintenanceScratchFlags  = syscall.MS_NOSUID | syscall.MS_NODEV | syscall.MS_NOEXEC
	temporaryDirectoryEnv    = "TMPDIR="
	fsckPreenMaximumExit     = 1
	fsckRepairCorrectedExits = 1 | 2
	hasJournalFeature        = "has_journal"

	erofsSuperblockOffset = 1024
	erofsSuperblockBytes  = 40
	erofsMagic            = 0xE0F5E1E2
	erofsBlockBitsOffset  = 12
	erofsBlocksOffset     = 36
	erofsMinimumBlockBits = 9
	erofsMaximumBlockBits = 16
)

func runFilesystemMaintenance(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	listener, err := guestcontrol.Listen(platform, fsmaintenance.Port)
	if err != nil {
		return err
	}
	if err := report.RunBootPhase(bootStarted, report.BootPhaseMaintenance, func() error {
		return fsmaintenance.Serve(listener, platform, func(operation fsmaintenance.Operation, request *http.Request) fsmaintenance.Result {
			if operation == fsmaintenance.OperationCleanGPU {
				return gpu.Clean(request.Context(), platform, cfg)
			}
			return maintainFilesystem(platform, operation, request)
		})
	}); err != nil {
		logging.Log("filesystem maintenance: %v", err)
	}
	awaitMachineTeardown()
	return nil
}

func maintainFilesystem(platform guestconfig.Platform, operation fsmaintenance.Operation, request *http.Request) fsmaintenance.Result {
	ctx := request.Context()
	target, err := mounts.ResolveDisk(ctx, platform, fsmaintenance.TargetSerial, mounts.BlockDeviceWaitTimeout)
	if err != nil {
		return fsmaintenance.Result{Error: err.Error()}
	}
	var result fsmaintenance.Result
	switch operation {
	case fsmaintenance.OperationRepair:
		result = repairFilesystem(ctx, target)
	case fsmaintenance.OperationGrow:
		result = checkedTool(ctx, target, fsmaintenance.Resize2fs, target)
	case fsmaintenance.OperationAddJournal:
		result = checkedTool(ctx, target, fsmaintenance.Tune2fs, "-O", hasJournalFeature, target)
	case fsmaintenance.OperationBuildErofs:
		result = buildErofs(platform, request, target)
	case fsmaintenance.OperationCleanGPU:
	}
	syscall.Sync()
	return result
}

func repairFilesystem(ctx context.Context, target string) fsmaintenance.Result {
	exit, output, err := runTool(ctx, nil, nil, fsmaintenance.E2fsck, "-f", "-y", target)
	if err != nil || exit&^fsckRepairCorrectedExits != 0 {
		return toolFailure("repair the filesystem", exit, output, err)
	}
	exit, output, err = runTool(ctx, nil, nil, fsmaintenance.E2fsck, "-f", "-n", target)
	if err != nil || exit != 0 {
		return toolFailure("verify the repaired filesystem", exit, output, err)
	}
	return fsmaintenance.Result{}
}

func checkedTool(ctx context.Context, target, name string, arguments ...string) fsmaintenance.Result {
	exit, output, err := runTool(ctx, nil, nil, fsmaintenance.E2fsck, "-f", "-p", target)
	if err != nil || exit > fsckPreenMaximumExit {
		return toolFailure("check the filesystem", exit, output, err)
	}
	exit, output, err = runTool(ctx, nil, nil, name, arguments...)
	if err != nil || exit != 0 {
		return toolFailure("run "+name, exit, output, err)
	}
	return fsmaintenance.Result{}
}

func buildErofs(platform guestconfig.Platform, request *http.Request, target string) fsmaintenance.Result {
	filesystemUUID, err := uuid.Parse(request.Header.Get(fsmaintenance.FilesystemUUIDHeader))
	if err != nil {
		return fsmaintenance.Result{Error: fmt.Sprintf("invalid filesystem UUID: %v", err)}
	}
	if err := mountMaintenanceScratch(request.Context(), platform); err != nil {
		return fsmaintenance.Result{Error: err.Error()}
	}
	exit, output, err := runTool(
		request.Context(),
		request.Body,
		[]string{temporaryDirectoryEnv + maintenanceScratchMount},
		fsmaintenance.MkfsErofs,
		fsmaintenance.MkfsErofsTarArguments(filesystemUUID.String(), target, !platform.HostProvided)...,
	)
	if err != nil || exit != 0 {
		return toolFailure("build the EROFS filesystem", exit, output, err)
	}
	if _, err := io.Copy(io.Discard, request.Body); err != nil {
		return fsmaintenance.Result{Error: fmt.Sprintf("drain the root filesystem stream: %v", err)}
	}
	imageBytes, err := erofsImageBytes(target)
	if err != nil {
		return fsmaintenance.Result{Error: err.Error()}
	}
	return fsmaintenance.Result{ImageBytes: imageBytes}
}

func mountMaintenanceScratch(ctx context.Context, platform guestconfig.Platform) error {
	if err := os.MkdirAll(maintenanceScratchMount, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create %s: %w", maintenanceScratchMount, err)
	}
	return mounts.MountDisk(ctx, platform, mounts.DiskMount{
		Serial: fsmaintenance.ScratchSerial, Target: maintenanceScratchMount, Filesystem: mounts.Ext4Filesystem,
		Flags: maintenanceScratchFlags, Timeout: mounts.BlockDeviceWaitTimeout,
	})
}

func runTool(ctx context.Context, stdin io.Reader, environment []string, name string, arguments ...string) (int, string, error) {
	command := exec.CommandContext(ctx, fsmaintenance.ToolPath(name), arguments...)
	command.Stdin = stdin
	command.Env = environment
	output := fsmaintenance.NewBoundedOutput()
	command.Stdout, command.Stderr = output, output
	err := command.Run()
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) {
		return exitErr.ExitCode(), output.String(), nil
	}
	if err != nil {
		return 0, output.String(), fmt.Errorf("run %s: %w", name, err)
	}
	return 0, output.String(), nil
}

func toolFailure(action string, exit int, output string, err error) fsmaintenance.Result {
	if err != nil {
		return fsmaintenance.Result{Error: fmt.Sprintf("%s: %v", action, err), Output: output}
	}
	return fsmaintenance.Result{Error: fmt.Sprintf("%s: exit status %d", action, exit), Output: output}
}

func erofsImageBytes(device string) (imageBytes int64, returnErr error) {
	file, err := os.Open(device)
	if err != nil {
		return 0, fmt.Errorf("open the EROFS filesystem: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(file, "EROFS filesystem"))
	}()
	superblock := make([]byte, erofsSuperblockBytes)
	if _, err := file.ReadAt(superblock, erofsSuperblockOffset); err != nil {
		return 0, fmt.Errorf("read the EROFS superblock: %w", err)
	}
	if binary.LittleEndian.Uint32(superblock) != erofsMagic {
		return 0, errors.New("mkfs.erofs did not write an EROFS superblock")
	}
	blockBits := superblock[erofsBlockBitsOffset]
	if blockBits < erofsMinimumBlockBits || blockBits > erofsMaximumBlockBits {
		return 0, fmt.Errorf("EROFS block size bits %d are out of range", blockBits)
	}
	return int64(binary.LittleEndian.Uint32(superblock[erofsBlocksOffset:])) << blockBits, nil
}
