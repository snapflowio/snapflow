// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/opencontainers/go-digest"
)

var errFileChanged = errors.New("the file changed while it was being hashed")

func ParseSHA256(value string) (digest.Digest, error) {
	parsed, err := digest.Parse(value)
	if err != nil {
		return "", err
	}
	if parsed.Algorithm() != digest.SHA256 {
		return "", fmt.Errorf("digest algorithm must be %s", digest.SHA256)
	}
	return parsed, nil
}

func ValidSHA256(value string) bool {
	_, err := ParseSHA256(value)
	return err == nil
}

func fileDigest(filePath string, size int64) (identity string, resultErr error) {
	file, err := os.Open(filePath)
	if err != nil {
		return "", err
	}
	defer func() {
		if err := file.Close(); err != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close %s: %w", filePath, err))
		}
	}()
	hash := sha256.New()
	written, err := io.Copy(hash, io.LimitReader(file, size+1))
	if err != nil {
		return "", err
	}
	if written != size {
		return "", errFileChanged
	}
	return digest.NewDigestFromBytes(digest.SHA256, hash.Sum(nil)).String(), nil
}
