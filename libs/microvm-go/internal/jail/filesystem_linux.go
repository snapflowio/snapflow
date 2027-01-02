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

package jail

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/unix"
)

const (
	loopControlDevice   = "/dev/loop-control"
	loopDevicePrefix    = "/dev/loop"
	loopBlockBytes      = 4096
	loopAttachAttempts  = 64
	jailedFilesystem    = "ext4"
	discardOption       = "discard"
	userNamespaceFile   = "ns/user"
	identityMapArgument = "snapflow-jail-identity-map"
)

func mountFilesystems(spec Spec) (returnErr error) {
	if len(spec.Filesystems) == 0 {
		return nil
	}
	if err := unix.Mount("proc", procMount, "proc", procFlags, ""); err != nil {
		return fmt.Errorf("mount the process view of the jail: %w", err)
	}
	identities, err := openIdentityMap(spec)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(identities, "the identity map")) }()
	for _, filesystem := range spec.Filesystems {
		if err := mountFilesystem(spec.Root, filesystem, identities); err != nil {
			return fmt.Errorf("mount %s into the jail: %w", filesystem.Image, err)
		}
	}
	return nil
}

func mountFilesystem(root string, filesystem Filesystem, identities *os.File) error {
	target := filepath.Join(root, filesystem.Target)
	if err := createMountPoint(target, true); err != nil {
		return err
	}
	device, err := attachLoopDevice(filesystem)
	if err != nil {
		return err
	}
	flags := uintptr(hardenedFlags)
	if filesystem.ReadOnly {
		flags |= unix.MS_RDONLY
	}
	var options string
	if filesystem.Discard {
		options = discardOption
	}
	mountErr := unix.Mount(device.Name(), target, jailedFilesystem, flags, options)
	if err := errors.Join(mountErr, device.Close()); err != nil {
		return fmt.Errorf("mount %s: %w", device.Name(), err)
	}
	return mapIdentities(target, identities)
}

func mapIdentities(target string, identities *os.File) error {
	tree, err := unix.OpenTree(unix.AT_FDCWD, target, unix.OPEN_TREE_CLONE|unix.OPEN_TREE_CLOEXEC)
	if err != nil {
		return fmt.Errorf("open the mount at %s: %w", target, err)
	}
	attributes := unix.MountAttr{Attr_set: unix.MOUNT_ATTR_IDMAP, Userns_fd: uint64(identities.Fd())}
	if err := unix.MountSetattr(tree, "", unix.AT_EMPTY_PATH, &attributes); err != nil {
		return errors.Join(fmt.Errorf("map the owners of the files at %s: %w", target, err), unix.Close(tree))
	}
	if err := unix.Unmount(target, unix.MNT_DETACH); err != nil {
		return errors.Join(fmt.Errorf("replace the mount at %s: %w", target, err), unix.Close(tree))
	}
	moveErr := unix.MoveMount(tree, "", unix.AT_FDCWD, target, unix.MOVE_MOUNT_F_EMPTY_PATH)
	if err := errors.Join(moveErr, unix.Close(tree)); err != nil {
		return fmt.Errorf("attach the mapped mount at %s: %w", target, err)
	}
	return nil
}

func openIdentityMap(spec Spec) (_ *os.File, returnErr error) {
	holder := &exec.Cmd{
		Path: selfExecPath,
		Args: []string{identityMapArgument},
		SysProcAttr: &syscall.SysProcAttr{
			Cloneflags:  syscall.CLONE_NEWUSER,
			UidMappings: identityMappings(spec.UID, spec.IDSpan),
			GidMappings: identityMappings(spec.GID, spec.IDSpan),
			Ptrace:      true,
			Pdeathsig:   syscall.SIGKILL,
		},
	}
	if err := holder.Start(); err != nil {
		return nil, fmt.Errorf("create the identity map of the jail: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, endIdentityHolder(holder))
	}()
	path := filepath.Join(procMount, strconv.Itoa(holder.Process.Pid), userNamespaceFile)
	namespace, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open the identity map of the jail: %w", err)
	}
	return namespace, nil
}

func endIdentityHolder(holder *exec.Cmd) error {
	if err := holder.Process.Kill(); err != nil {
		return fmt.Errorf("end the identity map process: %w", err)
	}
	for {
		var status unix.WaitStatus
		_, err := unix.Wait4(holder.Process.Pid, &status, 0, nil)
		if errors.Is(err, unix.EINTR) {
			continue
		}
		if err != nil {
			return fmt.Errorf("wait for the identity map process: %w", err)
		}
		if status.Exited() || status.Signaled() {
			return nil
		}
	}
}

func attachLoopDevice(filesystem Filesystem) (_ *os.File, returnErr error) {
	access := os.O_RDWR
	flags := uint32(unix.LO_FLAGS_AUTOCLEAR | unix.LO_FLAGS_DIRECT_IO)
	if filesystem.ReadOnly {
		access = os.O_RDONLY
		flags |= unix.LO_FLAGS_READ_ONLY
	}
	image, err := os.OpenFile(filesystem.Image, access|unix.O_NOFOLLOW, 0)
	if err != nil {
		return nil, fmt.Errorf("open the disk image: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(image, "the disk image")) }()
	control, err := os.OpenFile(loopControlDevice, os.O_RDWR, 0)
	if err != nil {
		return nil, fmt.Errorf("open the loop device control: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(control, "the loop device control")) }()
	configuration := unix.LoopConfig{
		Fd: uint32(image.Fd()), Size: loopBlockBytes, Info: unix.LoopInfo64{Flags: flags},
	}
	for range loopAttachAttempts {
		index, err := unix.IoctlRetInt(int(control.Fd()), unix.LOOP_CTL_GET_FREE)
		if err != nil {
			return nil, fmt.Errorf("find a free loop device: %w", err)
		}
		device, err := os.OpenFile(loopDevicePrefix+strconv.Itoa(index), access, 0)
		if err != nil {
			return nil, fmt.Errorf("open a loop device: %w", err)
		}
		err = unix.IoctlLoopConfigure(int(device.Fd()), &configuration)
		if err == nil {
			return device, nil
		}
		if closeErr := device.Close(); closeErr != nil || !errors.Is(err, unix.EBUSY) {
			return nil, errors.Join(fmt.Errorf("attach a loop device: %w", err), closeErr)
		}
	}
	return nil, fmt.Errorf("no loop device stayed free after %d attempts", loopAttachAttempts)
}
