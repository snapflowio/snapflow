// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package gitrepo

import (
	"context"
	"strings"
)

func (s *Service) CreateBranch(ctx context.Context, name string) error {
	_, err := s.git(ctx, "switch", quietFlag, "--create", name)
	return err
}

func (s *Service) ListBranches(ctx context.Context) ([]string, error) {
	output, err := s.git(ctx, "for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads")
	if err != nil {
		return nil, err
	}
	return strings.Fields(output), nil
}

func (s *Service) DeleteBranch(ctx context.Context, name string) error {
	_, err := s.git(ctx, "branch", quietFlag, "--delete", "--force", argumentSeparator, name)
	return err
}

func (s *Service) Checkout(ctx context.Context, revision string) error {
	_, err := s.git(ctx, "checkout", quietFlag, endOfOptions, revision, argumentSeparator)
	return err
}
