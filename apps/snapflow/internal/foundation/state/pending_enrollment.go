// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"context"
	"errors"
	"fmt"
)

const pendingEnrollmentReference = "00000000000000000000000000000000"

func PendingEnrollmentKeys(ctx context.Context, stateDirectory string) (EnrollmentKeys, error) {
	vault, err := NewPlatformVault(stateDirectory)
	if err != nil {
		return EnrollmentKeys{}, fmt.Errorf("open machine key vault: %w", err)
	}
	payload, err := vault.Get(ctx, pendingEnrollmentReference)
	if err == nil {
		return decodeKeys(payload)
	}
	if !errors.Is(err, ErrCredentialNotFound) {
		return EnrollmentKeys{}, fmt.Errorf("read pending enrollment keys: %w", err)
	}
	keys, err := GenerateEnrollmentKeys()
	if err != nil {
		return EnrollmentKeys{}, fmt.Errorf("generate pending enrollment keys: %w", err)
	}
	payload, err = encodeKeys(keys)
	if err != nil {
		return EnrollmentKeys{}, fmt.Errorf("encode pending enrollment keys: %w", err)
	}
	if err := vault.Put(ctx, pendingEnrollmentReference, payload); err != nil {
		return EnrollmentKeys{}, fmt.Errorf("store pending enrollment keys: %w", err)
	}
	return keys, nil
}

func DiscardPendingEnrollment(ctx context.Context, stateDirectory string) error {
	vault, err := NewPlatformVault(stateDirectory)
	if err != nil {
		return fmt.Errorf("open machine key vault: %w", err)
	}
	if err := vault.Delete(ctx, pendingEnrollmentReference); err != nil {
		return fmt.Errorf("delete pending enrollment keys: %w", err)
	}
	return nil
}
