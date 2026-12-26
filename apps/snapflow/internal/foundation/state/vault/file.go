// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vault

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
)

const (
	credentialDir      = "credentials"
	directoryMode      = 0o700
	credentialSuffix   = ".cred"
	credentialMode     = 0o600
	maximumSecretBytes = 1 << 20
)

type fileVault struct {
	directory string
	protector protector
}

func NewPlatform(stateDirectory string) (Vault, error) {
	protector, err := newProtector()
	if err != nil {
		return nil, err
	}
	directory := Directory(stateDirectory)
	if err := trustedpath.Create(directory, directoryMode); err != nil {
		return nil, fmt.Errorf("create machine credential directory: %w", err)
	}
	if err := os.Chmod(directory, directoryMode); err != nil {
		return nil, fmt.Errorf("protect machine credential directory: %w", err)
	}
	return &fileVault{directory: directory, protector: protector}, nil
}

func Directory(stateDirectory string) string {
	return filepath.Join(stateDirectory, credentialDir)
}

func (*fileVault) Backend() string { return vaultBackend }

func (vault *fileVault) Put(ctx context.Context, reference string, payload []byte) error {
	if err := validateKeyReference(reference); err != nil {
		return err
	}
	if len(payload) > maximumSecretBytes {
		return fmt.Errorf("machine credential exceeds %d bytes", maximumSecretBytes)
	}
	sealed, err := vault.protector.seal(ctx, reference, payload)
	if err != nil {
		return err
	}
	path := vault.path(reference)
	if err := atomicfile.WriteFile(path, sealed, credentialMode); err != nil {
		return fmt.Errorf("publish machine credential: %w", err)
	}
	if err := claimCredential(path); err != nil {
		return fmt.Errorf("own machine credential: %w", err)
	}
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("inspect machine credential: %w", err)
	}
	return requirePrivateCredential(path, info)
}

func (vault *fileVault) Get(ctx context.Context, reference string) ([]byte, error) {
	if err := validateKeyReference(reference); err != nil {
		return nil, err
	}
	path := vault.path(reference)
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("%w: %w", ErrCredentialNotFound, err)
	}
	if err != nil {
		return nil, fmt.Errorf("inspect machine credential: %w", err)
	}
	if !info.Mode().IsRegular() {
		return nil, errors.New("machine credential is not a regular file")
	}
	if err := requirePrivateCredential(path, info); err != nil {
		return nil, err
	}
	sealed, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read machine credential: %w", err)
	}
	if len(sealed) > maximumSecretBytes {
		return nil, fmt.Errorf("machine credential exceeds %d bytes", maximumSecretBytes)
	}
	return vault.protector.open(ctx, reference, path, sealed)
}

func (vault *fileVault) Delete(ctx context.Context, reference string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := validateKeyReference(reference); err != nil {
		return err
	}
	if err := os.Remove(vault.path(reference)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("delete machine credential: %w", err)
	}
	return atomicfile.SyncDirectory(vault.directory)
}

func (vault *fileVault) path(reference string) string {
	return filepath.Join(vault.directory, reference+credentialSuffix)
}
