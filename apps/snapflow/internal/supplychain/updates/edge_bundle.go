// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"archive/tar"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
)

const executableMask = 0o111

func ExtractEdgeBinary(bundle io.Reader, destination io.Writer) error {
	decompressed, err := gzip.NewReader(bundle)
	if err != nil {
		return fmt.Errorf("open edge bundle compression: %w", err)
	}
	archive := tar.NewReader(decompressed)
	header, err := archive.Next()
	if err != nil {
		return fmt.Errorf("read edge bundle entry: %w", err)
	}
	if header.Typeflag != tar.TypeReg || header.Name != EdgeBinaryName ||
		header.Mode&executableMask == 0 || header.Size <= 0 || header.Size > maximumEdgeBundleBytes {
		return fmt.Errorf("edge bundle must hold one executable named %s", EdgeBinaryName)
	}
	if _, err := io.CopyN(destination, archive, header.Size); err != nil {
		return fmt.Errorf("read the edge binary: %w", err)
	}
	if next, err := archive.Next(); !errors.Is(err, io.EOF) {
		return fmt.Errorf("edge bundle holds more than the edge binary: %v", next)
	}
	return decompressed.Close()
}
