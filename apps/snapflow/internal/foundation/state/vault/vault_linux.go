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
	"os/exec"
	"strings"
)

const (
	vaultBackend            = "systemd-credential"
	credentialNamePrefix    = "snapflow.machine."
	foreignAccess           = 0o077
	standardStream          = "-"
	encryptOperation        = "encrypt"
	decryptOperation        = "decrypt"
	systemdCredentialBinary = "systemd-creds"
)

type protector struct {
	binary string
}

func newProtector() (protector, error) {
	binary, err := exec.LookPath(systemdCredentialBinary)
	if err != nil {
		return protector{}, fmt.Errorf("systemd-creds is required for machine credential storage: %w", err)
	}
	return protector{binary: binary}, nil
}

func (protector protector) seal(ctx context.Context, reference string, payload []byte) ([]byte, error) {
	return protector.run(ctx, encryptOperation, reference, payload, standardStream)
}

func (protector protector) open(ctx context.Context, reference, path string, sealed []byte) ([]byte, error) {
	return protector.run(ctx, decryptOperation, reference, sealed, path)
}

func claimCredential(string) error { return nil }

func requirePrivateCredential(_ string, info fs.FileInfo) error {
	if info.Mode().Perm()&foreignAccess != 0 {
		return errors.New("machine credential has unsafe permissions")
	}
	return nil
}

func (protector protector) run(ctx context.Context, operation, reference string, input []byte, source string) ([]byte, error) {
	arguments := vaultArguments(operation, reference, source)
	command := exec.CommandContext(ctx, protector.binary, arguments...)
	command.Stdin = bytes.NewReader(input)
	var stdout bytes.Buffer
	var stderr bytes.Buffer
	command.Stdout = &stdout
	command.Stderr = &stderr
	if err := command.Run(); err != nil {
		detail := strings.TrimSpace(stderr.String())
		if detail != "" {
			return nil, fmt.Errorf("systemd-creds %s failed: %s: %w", operation, detail, err)
		}
		return nil, fmt.Errorf("systemd-creds %s failed: %w", operation, err)
	}
	if stdout.Len() > maximumSecretBytes {
		return nil, fmt.Errorf("systemd-creds output exceeds %d bytes", maximumSecretBytes)
	}
	return stdout.Bytes(), nil
}

func vaultArguments(operation, reference, source string) []string {
	arguments := []string{
		operation,
		"--name=" + credentialNamePrefix + reference,
	}
	if operation == encryptOperation {
		return append(arguments, standardStream, standardStream)
	}
	return append(arguments, source, standardStream)
}
