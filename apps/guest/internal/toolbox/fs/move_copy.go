// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"syscall"

	"golang.org/x/sys/unix"
)

const copiedDirectoryMode = 0o700

var (
	errSpecialFile   = errors.New("special files cannot be moved across filesystems")
	errMissingOwners = errors.New("file ownership is unavailable")
)

type copiedDirectory struct {
	path string
	info fs.FileInfo
}

type treeCopier struct {
	source      string
	destination string
	directories []copiedDirectory
}

func copyTree(source, destination string) error {
	copier := &treeCopier{source: source, destination: destination}
	if err := filepath.WalkDir(source, copier.copyEntry); err != nil {
		return err
	}
	for _, directory := range slices.Backward(copier.directories) {
		if err := preserveMetadata(directory.path, directory.info); err != nil {
			return err
		}
	}
	return nil
}

func (copier *treeCopier) copyEntry(path string, entry fs.DirEntry, walkErr error) error {
	if walkErr != nil {
		return walkErr
	}
	relative, err := filepath.Rel(copier.source, path)
	if err != nil {
		return err
	}
	target := filepath.Join(copier.destination, relative)
	info, err := entry.Info()
	if err != nil {
		return err
	}
	if info.IsDir() {
		if err := os.Mkdir(target, copiedDirectoryMode); err != nil {
			return err
		}
		copier.directories = append(copier.directories, copiedDirectory{path: target, info: info})
		return nil
	}
	if err := copyNonDirectory(path, target, info); err != nil {
		return err
	}
	return preserveMetadata(target, info)
}

func copyNonDirectory(source, target string, info fs.FileInfo) error {
	mode := info.Mode()
	switch {
	case mode&fs.ModeSymlink != 0:
		return copySymlink(source, target)
	case mode.IsRegular():
		return copyRegularFile(source, target, info)
	default:
		return fmt.Errorf("%w: %s", errSpecialFile, source)
	}
}

func copySymlink(source, target string) error {
	link, err := os.Readlink(source)
	if err != nil {
		return err
	}
	return os.Symlink(link, target)
}

func copyRegularFile(source, target string, info fs.FileInfo) (resultErr error) {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer func() {
		resultErr = errors.Join(resultErr, in.Close())
	}()
	out, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, info.Mode().Perm())
	if err != nil {
		return err
	}
	written, copyErr := io.Copy(out, in)
	if err := errors.Join(copyErr, out.Close()); err != nil {
		return err
	}
	if written != info.Size() {
		return fmt.Errorf("copied %d bytes of %s, expected %d", written, source, info.Size())
	}
	return nil
}

func preserveMetadata(target string, info fs.FileInfo) error {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return fmt.Errorf("%w: %s", errMissingOwners, target)
	}
	if err := os.Lchown(target, int(stat.Uid), int(stat.Gid)); err != nil {
		return err
	}
	if info.Mode()&fs.ModeSymlink == 0 {
		if err := os.Chmod(target, info.Mode()); err != nil {
			return err
		}
	}
	times := []unix.Timespec{
		unix.NsecToTimespec(stat.Atim.Nano()),
		unix.NsecToTimespec(stat.Mtim.Nano()),
	}
	if err := unix.UtimesNanoAt(unix.AT_FDCWD, target, times, unix.AT_SYMLINK_NOFOLLOW); err != nil {
		return fmt.Errorf("preserve times of %s: %w", target, err)
	}
	return nil
}
