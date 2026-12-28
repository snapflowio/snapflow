// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strings"

	"github.com/snapflowio/guest/internal/guestenv"
)

const (
	cloneDirectoryMode = 0o755
	originRemote       = "origin"
	originFetch        = "remote.origin.fetch"
	headReference      = "HEAD"
)

type CloneOptions struct {
	URL             string
	Branch          string
	CommitSHA       string
	Credentials     *Credentials
	InsecureSkipTLS bool
}

func (s *Service) Clone(ctx context.Context, options CloneOptions) error {
	user, err := guestenv.DefaultUser()
	if err != nil {
		return err
	}
	_, statErr := os.Lstat(s.WorkDir)
	if statErr != nil && !errors.Is(statErr, fs.ErrNotExist) {
		return fmt.Errorf("inspect %s: %w", s.WorkDir, statErr)
	}
	if err := user.MkdirAll(s.WorkDir, cloneDirectoryMode); err != nil {
		return err
	}
	cloneErr := s.clone(ctx, options)
	if cloneErr == nil || statErr == nil {
		return cloneErr
	}
	if err := os.RemoveAll(s.WorkDir); err != nil {
		return errors.Join(cloneErr, fmt.Errorf("remove the incomplete clone %s: %w", s.WorkDir, err))
	}
	return cloneErr
}

func (s *Service) clone(ctx context.Context, options CloneOptions) error {
	arguments := []string{"clone", quietFlag, "--single-branch"}
	if options.Branch != "" {
		arguments = append(arguments, "--branch="+options.Branch)
	}
	_, err := run(ctx, command{
		credentials:     options.Credentials,
		insecureSkipTLS: options.InsecureSkipTLS,
		arguments:       append(arguments, argumentSeparator, options.URL, s.WorkDir),
	})
	if err != nil || options.CommitSHA == "" {
		return err
	}
	_, err = s.git(ctx, "checkout", quietFlag, "--detach", endOfOptions, options.CommitSHA, argumentSeparator)
	return err
}

func (s *Service) Pull(ctx context.Context, credentials *Credentials) error {
	_, err := run(ctx, command{
		directory: s.WorkDir, credentials: credentials,
		arguments: []string{"pull", quietFlag, "--ff-only", originRemote},
	})
	return err
}

func (s *Service) Push(ctx context.Context, credentials *Credentials) error {
	branch, err := s.git(ctx, "branch", "--show-current")
	if err != nil {
		return err
	}
	if branch = strings.TrimSpace(branch); branch == "" {
		_, err := run(ctx, command{
			directory: s.WorkDir, credentials: credentials,
			arguments: []string{"push", quietFlag, originRemote, headReference},
		})
		return err
	}
	tracked := fmt.Sprintf("+refs/heads/%[1]s:refs/remotes/%[2]s/%[1]s", branch, originRemote)
	if _, err := run(ctx, command{
		directory: s.WorkDir, credentials: credentials,
		arguments: []string{configFlag, originFetch + "=" + tracked, "push", quietFlag, "--set-upstream", originRemote, headReference},
	}); err != nil {
		return err
	}
	_, err = s.git(ctx, "config", "--fixed-value", "--replace-all", originFetch, tracked, tracked)
	return err
}
