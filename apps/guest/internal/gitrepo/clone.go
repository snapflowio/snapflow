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

	"github.com/go-git/go-git/v5"
	"github.com/go-git/go-git/v5/plumbing"
	"github.com/go-git/go-git/v5/plumbing/protocol/packp/capability"
	"github.com/go-git/go-git/v5/plumbing/transport"
	githttp "github.com/go-git/go-git/v5/plumbing/transport/http"
	"github.com/snapflowio/guest/internal/sandbox"
)

const (
	cloneDirectoryMode = 0o755
	singleBranchFlag   = "--single-branch"
	branchFlag         = "--branch"
	detachFlag         = "--detach"
	optionPrefix       = "-"
)

func ConfigureTransport() {
	transport.UnsupportedCapabilities = []capability.Capability{capability.ThinPack}
}

type CloneOptions struct {
	URL             string
	Branch          string
	CommitSHA       string
	Auth            *githttp.BasicAuth
	InsecureSkipTLS bool
}

func (s *Service) Clone(ctx context.Context, options CloneOptions) error {
	user, err := sandbox.DefaultUser()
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
	clone := s.cloneInProcess
	if cliInstalled() {
		clone = s.cloneWithCLI
	}
	cloneErr := clone(ctx, options)
	if cloneErr == nil {
		return user.OwnTree(s.WorkDir)
	}
	if statErr == nil {
		return cloneErr
	}
	if err := os.RemoveAll(s.WorkDir); err != nil {
		return errors.Join(cloneErr, fmt.Errorf("remove the incomplete clone %s: %w", s.WorkDir, err))
	}
	return cloneErr
}

func (s *Service) cloneWithCLI(ctx context.Context, options CloneOptions) error {
	if strings.HasPrefix(options.CommitSHA, optionPrefix) {
		return fmt.Errorf("commit %q: %w", options.CommitSHA, plumbing.ErrReferenceNotFound)
	}
	args := []string{"clone", quietFlag, singleBranchFlag}
	if options.Branch != "" {
		args = append(args, branchFlag, options.Branch)
	}
	if _, err := runGit(ctx, gitCommand{
		auth:            options.Auth,
		insecureSkipTLS: options.InsecureSkipTLS,
		args:            append(args, argumentSeparator, options.URL, s.WorkDir),
	}); err != nil {
		return err
	}
	if options.CommitSHA == "" {
		return nil
	}
	_, err := runGit(ctx, gitCommand{dir: s.WorkDir, args: []string{"checkout", quietFlag, detachFlag, options.CommitSHA, argumentSeparator}})
	return err
}

func (s *Service) cloneInProcess(ctx context.Context, options CloneOptions) error {
	cloneOptions := &git.CloneOptions{
		URL:             options.URL,
		SingleBranch:    true,
		InsecureSkipTLS: options.InsecureSkipTLS,
		Auth:            options.Auth,
	}
	if options.Branch != "" {
		cloneOptions.ReferenceName = plumbing.NewBranchReferenceName(options.Branch)
	}
	repository, err := git.PlainCloneContext(ctx, s.WorkDir, false, cloneOptions)
	if err != nil {
		return err
	}
	if options.CommitSHA == "" {
		return nil
	}
	worktree, err := repository.Worktree()
	if err != nil {
		return err
	}
	return worktree.Checkout(&git.CheckoutOptions{Hash: plumbing.NewHash(options.CommitSHA)})
}
