// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package statefile

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
)

const (
	minimumSecretBytes        = 32
	currentDirectoryName      = "."
	privateDirectoryMode      = os.FileMode(0o700)
	privateFileMode           = os.FileMode(0o600)
	nonOwnerPermissionBitmask = os.FileMode(0o077)
)

func LoadOrCreateSecret(
	directory string,
	filename string,
	size int,
) ([]byte, error) {
	if !filepath.IsAbs(directory) || filepath.Base(filename) != filename ||
		filename == currentDirectoryName || size < minimumSecretBytes {
		return nil, errors.New("secret state path or size is invalid")
	}
	if err := os.MkdirAll(directory, privateDirectoryMode); err != nil {
		return nil, fmt.Errorf("create state directory %s: %w", directory, err)
	}
	path := filepath.Join(directory, filename)
	secret, err := readSecret(path, size)
	if err == nil {
		return secret, nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	secret = make([]byte, size)
	if _, err := io.ReadFull(rand.Reader, secret); err != nil {
		return nil, fmt.Errorf("generate state secret: %w", err)
	}
	if err := atomicfile.Create(path, secret, privateFileMode); err != nil {
		clear(secret)
		if errors.Is(err, os.ErrExist) {
			return readSecret(path, size)
		}
		return nil, fmt.Errorf("install state secret: %w", err)
	}
	return secret, nil
}

func readSecret(path string, size int) ([]byte, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return nil, fmt.Errorf("inspect state secret: %w", err)
	}
	if !info.Mode().IsRegular() ||
		info.Mode().Perm()&nonOwnerPermissionBitmask != 0 {
		return nil, errors.New("state secret must be a regular file with mode 0600 or stricter")
	}
	payload, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read state secret: %w", err)
	}
	if len(payload) != size {
		clear(payload)
		return nil, fmt.Errorf(
			"state secret has %d bytes, expected %d",
			len(payload),
			size,
		)
	}
	return payload, nil
}
