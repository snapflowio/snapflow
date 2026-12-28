// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vault

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"unsafe"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"golang.org/x/sys/windows"
)

const (
	vaultBackend         = "windows-data-protection"
	credentialNamePrefix = "snapflow.machine."
	protectionFlags      = windows.CRYPTPROTECT_LOCAL_MACHINE | windows.CRYPTPROTECT_UI_FORBIDDEN
)

type protector struct{}

func newProtector() (protector, error) { return protector{}, nil }

func (protector) seal(ctx context.Context, reference string, payload []byte) ([]byte, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	var sealed windows.DataBlob
	err := windows.CryptProtectData(dataBlob(payload), nil, credentialEntropy(reference), 0, nil, protectionFlags, &sealed)
	if err != nil {
		return nil, fmt.Errorf("protect machine credential: %w", err)
	}
	return takeBlob(sealed)
}

func (protector) open(ctx context.Context, reference, _ string, sealed []byte) ([]byte, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(sealed) == 0 {
		return nil, errors.New("machine credential is empty")
	}
	var payload windows.DataBlob
	err := windows.CryptUnprotectData(dataBlob(sealed), nil, credentialEntropy(reference), 0, nil, protectionFlags, &payload)
	if err != nil {
		return nil, fmt.Errorf("read protected machine credential: %w", err)
	}
	return takeBlob(payload)
}

func claimCredential(path string) error {
	return trustedpath.Own(path)
}

func requirePrivateCredential(path string, _ fs.FileInfo) error {
	if err := trustedpath.MakePrivate(path); err != nil {
		return fmt.Errorf("machine credential must be private to SYSTEM and Administrators: %w", err)
	}
	return nil
}

func credentialEntropy(reference string) *windows.DataBlob {
	return dataBlob([]byte(credentialNamePrefix + reference))
}

func dataBlob(value []byte) *windows.DataBlob {
	return &windows.DataBlob{Size: uint32(len(value)), Data: unsafe.SliceData(value)}
}

func takeBlob(blob windows.DataBlob) ([]byte, error) {
	if blob.Data == nil {
		return nil, errors.New("the data protection service returned nothing")
	}
	value := unsafe.Slice(blob.Data, blob.Size)
	copied := bytes.Clone(value)
	clear(value)
	if _, err := windows.LocalFree(windows.Handle(unsafe.Pointer(blob.Data))); err != nil {
		return nil, fmt.Errorf("release protected data: %w", err)
	}
	return copied, nil
}
