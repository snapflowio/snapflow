// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sshgateway

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"golang.org/x/crypto/ssh"
)

const (
	privateKeyPEMType    = "PRIVATE KEY"
	hostKeyDirectoryMode = 0o700
	hostKeyFileMode      = 0o600
)

func loadOrCreateHostKey(path string) (ssh.Signer, error) {
	payload, err := readRegularFile(path)
	if err != nil {
		if !errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("read SSH host key: %w", err)
		}
		if err := generateHostKey(path); err != nil && !errors.Is(err, os.ErrExist) {
			return nil, fmt.Errorf("generate SSH host key: %w", err)
		}
		payload, err = readRegularFile(path)
		if err != nil {
			return nil, fmt.Errorf("read generated SSH host key: %w", err)
		}
	}
	signer, err := ssh.ParsePrivateKey(payload)
	if err != nil {
		return nil, fmt.Errorf("parse SSH host key: %w", err)
	}
	return signer, nil
}

func readRegularFile(path string) ([]byte, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return nil, err
	}
	if info.Mode()&os.ModeSymlink != 0 || !info.Mode().IsRegular() {
		return nil, fmt.Errorf("path must be a regular non-symlink file: %s", path)
	}
	return os.ReadFile(path)
}

func generateHostKey(path string) error {
	if err := trustedpath.Create(filepath.Dir(path), hostKeyDirectoryMode); err != nil {
		return fmt.Errorf("create SSH host key directory: %w", err)
	}
	payload, err := encodeHostKey()
	if err != nil {
		return err
	}
	return atomicfile.Create(path, payload, hostKeyFileMode)
}

func encodeHostKey() ([]byte, error) {
	_, privateKey, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, fmt.Errorf("generate Ed25519 host key: %w", err)
	}
	encodedKey, err := x509.MarshalPKCS8PrivateKey(privateKey)
	if err != nil {
		return nil, fmt.Errorf("encode Ed25519 host key: %w", err)
	}
	var payload bytes.Buffer
	if err := pem.Encode(&payload, &pem.Block{Type: privateKeyPEMType, Bytes: encodedKey}); err != nil {
		return nil, fmt.Errorf("encode SSH host key PEM: %w", err)
	}
	return payload.Bytes(), nil
}
