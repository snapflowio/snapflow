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

//go:build windows

package gpu

import (
	"archive/tar"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/google/uuid"
	"golang.org/x/sys/windows"

	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	driverDiskOwner      = "gpu-driver"
	driverDiskExtension  = ".erofs"
	driverDiskLayout     = "1"
	driverFileMode       = 0o555
	driverFilesDirectory = "drivers"
	libraryDirectory     = "lib"
	toolDirectory        = "bin"
	statusTool           = "nvidia-smi"
	cudaLibrary          = libraryDirectory + "/libcuda.so.1"
	bridgeLibrary        = libraryDirectory + "/libdxcore.so"
	driverLibraryPath    = `lxss\lib`
	bridgeLibraryPath    = `WSL\lib`
	archiveBlockBytes    = 512
	archiveHeaderBlocks  = 3
	archiveTrailerBlocks = 2
)

var errIncompleteDriver = errors.New("this computer lacks the Linux GPU files; install the current NVIDIA driver and run \"wsl --install --no-distribution\", then restart the computer")

func GuestFeatures() []guest.Feature {
	return nil
}

type DriverDisk struct {
	config DriverDiskConfig
	mu     sync.Mutex
}

type driverFile struct {
	source string
	target string
	info   os.FileInfo
}

func NewDriverDisk(config DriverDiskConfig) *DriverDisk {
	return &DriverDisk{config: config}
}

func (d *DriverDisk) Prepare(ctx context.Context, assignments []Assignment) (string, error) {
	var directories []string
	for _, assignment := range assignments {
		if !slices.Contains(directories, assignment.DriverFiles) {
			directories = append(directories, assignment.DriverFiles)
		}
	}
	files, err := collectDriverFiles(directories)
	if err != nil {
		return "", err
	}
	identity := driverIdentity(files)
	disk := filepath.Join(d.config.Directory, identity.String()+driverDiskExtension)
	d.mu.Lock()
	defer d.mu.Unlock()
	if _, err := os.Stat(disk); !errors.Is(err, os.ErrNotExist) {
		return disk, err
	}
	if err := d.build(ctx, files, identity, disk); err != nil {
		return "", fmt.Errorf("build the GPU driver disk: %w", err)
	}
	if err := d.removeOthers(disk); err != nil {
		d.config.Logger.WarnContext(ctx, "could not remove the disks of earlier GPU drivers", "error", err)
	}
	return disk, nil
}

func collectDriverFiles(driverDirectories []string) ([]driverFile, error) {
	system, err := windows.GetSystemDirectory()
	if err != nil {
		return nil, fmt.Errorf("find the Windows system folder: %w", err)
	}
	programs, err := windows.KnownFolderPath(windows.FOLDERID_ProgramFiles, windows.KF_FLAG_DEFAULT)
	if err != nil {
		return nil, fmt.Errorf("find the program folder: %w", err)
	}
	collected := make(map[string]driverFile)
	for _, directory := range driverDirectories {
		target := path.Join(driverFilesDirectory, filepath.Base(directory))
		if err := collectDirectory(collected, directory, target, isLinuxDriverFile); err != nil {
			return nil, err
		}
	}
	libraries := filepath.Join(system, driverLibraryPath)
	if err := collectDirectory(collected, libraries, libraryDirectory, isLibrary); err != nil {
		return nil, err
	}
	if err := collectDirectory(collected, libraries, toolDirectory, isStatusTool); err != nil {
		return nil, err
	}
	if err := collectDirectory(collected, filepath.Join(programs, bridgeLibraryPath), libraryDirectory, isBridgeLibrary); err != nil {
		return nil, err
	}
	for _, required := range []string{cudaLibrary, bridgeLibrary, path.Join(toolDirectory, statusTool)} {
		if _, found := collected[required]; !found {
			return nil, fmt.Errorf("%w (%s is missing)", errIncompleteDriver, path.Base(required))
		}
	}
	files := make([]driverFile, 0, len(collected))
	for _, file := range collected {
		files = append(files, file)
	}
	slices.SortFunc(files, func(left, right driverFile) int { return strings.Compare(left.target, right.target) })
	return files, nil
}

func collectDirectory(collected map[string]driverFile, source, target string, wanted func(string) bool) error {
	entries, err := os.ReadDir(source)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list the GPU driver files: %w", err)
	}
	for _, entry := range entries {
		if !entry.Type().IsRegular() || !wanted(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			return fmt.Errorf("inspect GPU driver file %s: %w", entry.Name(), err)
		}
		name := path.Join(target, entry.Name())
		collected[name] = driverFile{source: filepath.Join(source, entry.Name()), target: name, info: info}
	}
	return nil
}

func isLibrary(name string) bool {
	return strings.HasPrefix(name, "lib") && strings.Contains(name, ".so")
}

func isLinuxDriverFile(name string) bool {
	return isLibrary(name) || isStatusTool(name) || filepath.Ext(name) == ".bin"
}

func isStatusTool(name string) bool {
	return name == statusTool
}

func isBridgeLibrary(name string) bool {
	return isLibrary(name) && (strings.HasPrefix(name, "libd3d12") || strings.HasPrefix(name, "libdxcore"))
}

func driverIdentity(files []driverFile) uuid.UUID {
	var description strings.Builder
	description.WriteString(driverDiskLayout)
	for _, file := range files {
		fmt.Fprintf(&description, "\n%s %d %d", file.target, file.info.Size(), file.info.ModTime().UnixNano())
	}
	return uuid.NewSHA1(uuid.NameSpaceOID, []byte(description.String()))
}

func (d *DriverDisk) build(ctx context.Context, files []driverFile, identity uuid.UUID, disk string) (returnErr error) {
	workspace, err := d.config.Scratch.Open(ctx, driverDiskOwner, 0)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, workspace.Close()) }()
	if err := os.MkdirAll(d.config.Directory, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the folder of the GPU driver disk: %w", err)
	}
	built := filepath.Join(workspace.Path(), filepath.Base(disk))
	if err := d.config.Formatter.Build(ctx, erofs.BuildRequest{
		DiskPath: built, WorkDir: workspace.Path(), FilesystemUUID: identity.String(), ContentLimit: archiveBytes(files),
		Stream: func(output io.Writer) error { return writeDriverArchive(output, files) },
	}); err != nil {
		return err
	}
	if err := fileio.SyncPaths(built); err != nil {
		return err
	}
	if err := os.Rename(built, disk); err != nil {
		return fmt.Errorf("install the GPU driver disk: %w", err)
	}
	return fileio.SyncPaths(disk)
}

func (d *DriverDisk) removeOthers(current string) error {
	disks, err := filepath.Glob(filepath.Join(d.config.Directory, "*"+driverDiskExtension))
	if err != nil {
		return fmt.Errorf("list the GPU driver disks: %w", err)
	}
	var failures []error
	for _, disk := range disks {
		if disk != current {
			failures = append(failures, fileio.Remove(disk, "outdated GPU driver disk"))
		}
	}
	return errors.Join(failures...)
}

func archiveDirectories(files []driverFile) []string {
	var directories []string
	for _, file := range files {
		for directory := path.Dir(file.target); directory != "."; directory = path.Dir(directory) {
			if !slices.Contains(directories, directory) {
				directories = append(directories, directory)
			}
		}
	}
	slices.Sort(directories)
	return directories
}

func archiveBytes(files []driverFile) int64 {
	blocks := int64(archiveTrailerBlocks + len(archiveDirectories(files)) + len(files)*archiveHeaderBlocks)
	for _, file := range files {
		blocks += (file.info.Size() + archiveBlockBytes - 1) / archiveBlockBytes
	}
	return blocks * archiveBlockBytes
}

func writeDriverArchive(output io.Writer, files []driverFile) error {
	archive := tar.NewWriter(output)
	for _, directory := range archiveDirectories(files) {
		if err := archive.WriteHeader(&tar.Header{Typeflag: tar.TypeDir, Name: directory + "/", Mode: driverFileMode}); err != nil {
			return fmt.Errorf("add folder %s to the GPU driver disk: %w", directory, err)
		}
	}
	for _, file := range files {
		if err := writeDriverFile(archive, file); err != nil {
			return fmt.Errorf("add %s to the GPU driver disk: %w", file.target, err)
		}
	}
	return archive.Close()
}

func writeDriverFile(archive *tar.Writer, file driverFile) (returnErr error) {
	source, err := os.Open(file.source)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, source.Close()) }()
	if err := archive.WriteHeader(&tar.Header{
		Typeflag: tar.TypeReg, Name: file.target, Mode: driverFileMode, Size: file.info.Size(),
	}); err != nil {
		return err
	}
	_, err = io.Copy(archive, source)
	return err
}
