/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

package console

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
)

const (
	tokenFileStdin     = "-"
	tokenFileReadLimit = 4096
)

func enrollmentToken(tokenFile string, stdin io.Reader, lookup func(string) (string, bool)) (string, error) {
	if tokenFile == "" {
		token, found := lookup(tokenEnvironment)
		if !found {
			return "", nil
		}
		return strings.TrimSpace(token), nil
	}
	if tokenFile == tokenFileStdin {
		return readEnrollmentToken(stdin, text.EnrollKeyStdin)
	}
	return readEnrollmentTokenFile(tokenFile)
}

func readEnrollmentTokenFile(path string) (token string, resultErr error) {
	file, err := os.Open(path)
	if err != nil {
		return "", cli.Fail(cli.ExitConfigurationError, fmt.Errorf("open enrollment key file: %w", err), text.EnrollKeyFileHint)
	}
	defer func() { resultErr = errors.Join(resultErr, file.Close()) }()
	info, err := file.Stat()
	if err != nil {
		return "", fmt.Errorf("inspect enrollment key file: %w", err)
	}
	if !info.Mode().IsRegular() {
		return "", cli.Fail(cli.ExitConfigurationError, errors.New(text.EnrollKeyFileNotRegular), text.EnrollKeyFileHint)
	}
	private, err := trustedpath.Private(path, info)
	if err != nil {
		return "", fmt.Errorf("inspect enrollment key file access: %w", err)
	}
	if !private {
		return "", cli.Fail(cli.ExitConfigurationError, errors.New(text.EnrollKeyFileShared), text.EnrollKeyFileHint)
	}
	return readEnrollmentToken(file, path)
}

func readEnrollmentToken(source io.Reader, name string) (string, error) {
	line, err := bufio.NewReader(io.LimitReader(source, tokenFileReadLimit)).ReadString('\n')
	if err != nil && !errors.Is(err, io.EOF) {
		return "", fmt.Errorf("read enrollment key from %s: %w", name, err)
	}
	token := strings.TrimSpace(line)
	if token == "" {
		return "", cli.Fail(cli.ExitConfigurationError, fmt.Errorf("%s: %s", text.EnrollKeyEmpty, name), text.AddMachineHint)
	}
	return token, nil
}
