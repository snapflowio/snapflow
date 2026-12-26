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
	"syscall"

	"github.com/snapflowio/guest/internal/guestenv"
)

const (
	uploadDirectoryMode = 0o755
	uploadFileMode      = 0o644
	temporarySuffix     = ".upload-*"
)

type fileTarget struct {
	path  string
	mode  fs.FileMode
	owner func(path string) error
}

func writeFile(container guestenv.Container, destination string, source io.Reader) (written int64, resultErr error) {
	user, err := container.DefaultUser()
	if err != nil {
		return 0, err
	}
	target, err := resolveTarget(destination, user)
	if err != nil {
		return 0, err
	}
	if err := user.MkdirAll(filepath.Dir(target.path), uploadDirectoryMode); err != nil {
		return 0, fmt.Errorf("mkdir: %w", err)
	}
	temporary, err := os.CreateTemp(filepath.Dir(target.path), filepath.Base(target.path)+temporarySuffix)
	if err != nil {
		return 0, fmt.Errorf("create: %w", err)
	}
	defer func() {
		if resultErr != nil {
			if err := os.Remove(temporary.Name()); err != nil && !errors.Is(err, fs.ErrNotExist) {
				resultErr = errors.Join(resultErr, err)
			}
		}
	}()
	written, copyErr := io.Copy(temporary, source)
	if err := errors.Join(copyErr, temporary.Chmod(target.mode), temporary.Close()); err != nil {
		return written, fmt.Errorf("write: %w", err)
	}
	if err := target.owner(temporary.Name()); err != nil {
		return written, fmt.Errorf("own: %w", err)
	}
	if err := installFile(temporary.Name(), target.path); err != nil {
		return written, fmt.Errorf("install: %w", err)
	}
	return written, nil
}

func installFile(temporary, destination string) error {
	err := os.Rename(temporary, destination)
	if !errors.Is(err, syscall.EBUSY) {
		return err
	}
	return errors.Join(overwriteMountedFile(temporary, destination), os.Remove(temporary))
}

func overwriteMountedFile(source, destination string) error {
	content, err := os.Open(source)
	if err != nil {
		return err
	}
	mounted, err := os.OpenFile(destination, os.O_WRONLY|os.O_TRUNC, 0)
	if err != nil {
		return errors.Join(err, content.Close())
	}
	_, copyErr := io.Copy(mounted, content)
	return errors.Join(copyErr, mounted.Close(), content.Close())
}

func resolveTarget(destination string, user guestenv.User) (fileTarget, error) {
	path, err := filepath.EvalSymlinks(destination)
	if errors.Is(err, fs.ErrNotExist) {
		return fileTarget{path: destination, mode: uploadFileMode, owner: user.Own}, nil
	}
	if err != nil {
		return fileTarget{}, fmt.Errorf("resolve %s: %w", destination, err)
	}
	info, err := os.Stat(path)
	if err != nil {
		return fileTarget{}, fmt.Errorf("inspect %s: %w", path, err)
	}
	if !info.Mode().IsRegular() {
		return fileTarget{}, fmt.Errorf("%s is not a regular file", destination)
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return fileTarget{path: path, mode: info.Mode().Perm(), owner: user.Own}, nil
	}
	return fileTarget{
		path: path,
		mode: info.Mode().Perm(),
		owner: func(temporary string) error {
			return os.Lchown(temporary, int(stat.Uid), int(stat.Gid))
		},
	}, nil
}
