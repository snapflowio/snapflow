// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package payoutshash_test

import (
	"encoding/json"
	"math/big"
	"os"
	"testing"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/crypto"

	"github.com/snapflowio/contracts-go/payouts"
	"github.com/snapflowio/contracts-go/payoutshash"
)

const (
	vectorsPath    = "../../../apps/contracts/test/vectors/vouchers.json"
	decimalBase    = 10
	recoveryOffset = 27
)

type named struct {
	Name string `json:"name"`
}

type signed struct {
	Digest    common.Hash   `json:"digest"`
	Signature hexutil.Bytes `json:"signature"`
}

type hostWithdrawalVector struct {
	named
	Host     common.Address `json:"host"`
	Relayer  common.Address `json:"relayer"`
	RelayFee string         `json:"relayFee"`
	Nonce    string         `json:"nonce"`
	Deadline string         `json:"deadline"`
	signed
}

type payoutAddressVector struct {
	named
	Host     common.Address `json:"host"`
	Payout   common.Address `json:"payout"`
	Nonce    string         `json:"nonce"`
	Deadline string         `json:"deadline"`
	signed
}

type payoutsVectors struct {
	ChainID           int64                  `json:"chainId"`
	VerifyingContract common.Address         `json:"verifyingContract"`
	DomainName        string                 `json:"domainName"`
	DomainVersion     string                 `json:"domainVersion"`
	Limits            map[string]string      `json:"limits"`
	Host              common.Address         `json:"host"`
	HostWithdrawals   []hostWithdrawalVector `json:"hostWithdrawals"`
	PayoutAddresses   []payoutAddressVector  `json:"payoutAddresses"`
}

func loadVectors(t *testing.T) (payoutsVectors, payoutshash.Domain) {
	t.Helper()
	raw, err := os.ReadFile(vectorsPath)
	if err != nil {
		t.Fatalf("read vectors: %v", err)
	}
	var file struct {
		Payouts payoutsVectors `json:"payouts"`
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		t.Fatalf("decode vectors: %v", err)
	}
	vectors := file.Payouts
	return vectors, payoutshash.Domain{
		ChainID:           big.NewInt(vectors.ChainID),
		VerifyingContract: vectors.VerifyingContract,
	}
}

func decimal(t *testing.T, value string) *big.Int {
	t.Helper()
	n, ok := new(big.Int).SetString(value, decimalBase)
	if !ok {
		t.Fatalf("invalid decimal %q", value)
	}
	return n
}

func expectSigned(t *testing.T, digest common.Hash, want signed, wantSigner common.Address) {
	t.Helper()
	if digest != want.Digest {
		t.Fatalf("digest = %s, want %s", digest, want.Digest)
	}
	signature := append([]byte(nil), want.Signature...)
	signature[crypto.RecoveryIDOffset] -= recoveryOffset
	publicKey, err := crypto.SigToPub(digest.Bytes(), signature)
	if err != nil {
		t.Fatalf("recover: %v", err)
	}
	if signer := crypto.PubkeyToAddress(*publicKey); signer != wantSigner {
		t.Fatalf("signer = %s, want %s", signer, wantSigner)
	}
}

func TestDomainMatchesContractVectors(t *testing.T) {
	vectors, _ := loadVectors(t)
	if payoutshash.DomainName != vectors.DomainName || payoutshash.DomainVersion != vectors.DomainVersion {
		t.Fatalf("domain = %s %s, want %s %s",
			payoutshash.DomainName, payoutshash.DomainVersion, vectors.DomainName, vectors.DomainVersion)
	}
}

func TestHostWithdrawalsMatchContractVectors(t *testing.T) {
	vectors, domain := loadVectors(t)
	for _, entry := range vectors.HostWithdrawals {
		t.Run(entry.Name, func(t *testing.T) {
			withdrawal := payouts.HostWithdrawal{
				Host:     entry.Host,
				Relayer:  entry.Relayer,
				RelayFee: decimal(t, entry.RelayFee),
				Nonce:    decimal(t, entry.Nonce),
				Deadline: decimal(t, entry.Deadline),
			}
			digest, err := payoutshash.HostWithdrawalDigest(domain, withdrawal)
			if err != nil {
				t.Fatalf("digest: %v", err)
			}
			expectSigned(t, digest, entry.signed, vectors.Host)
		})
	}
}

func TestPayoutAddressesMatchContractVectors(t *testing.T) {
	vectors, domain := loadVectors(t)
	for _, entry := range vectors.PayoutAddresses {
		t.Run(entry.Name, func(t *testing.T) {
			change := payouts.PayoutAddress{
				Host:     entry.Host,
				Payout:   entry.Payout,
				Nonce:    decimal(t, entry.Nonce),
				Deadline: decimal(t, entry.Deadline),
			}
			digest, err := payoutshash.PayoutAddressDigest(domain, change)
			if err != nil {
				t.Fatalf("digest: %v", err)
			}
			expectSigned(t, digest, entry.signed, vectors.Host)
		})
	}
}

func expectMirrored(t *testing.T, mirrored map[string]*big.Int, limits map[string]string) {
	t.Helper()
	if len(mirrored) != len(limits) {
		t.Fatalf("mirrored %d limits, the contract has %d", len(mirrored), len(limits))
	}
	for name, value := range mirrored {
		want, found := limits[name]
		if !found {
			t.Fatalf("limit %s is not in the vectors", name)
		}
		if value.Cmp(decimal(t, want)) != 0 {
			t.Fatalf("%s = %s, want %s", name, value, want)
		}
	}
}

func seconds(duration time.Duration) *big.Int {
	return big.NewInt(int64(duration / time.Second))
}

func TestPayoutsLimitsMatchContractVectors(t *testing.T) {
	vectors, _ := loadVectors(t)
	expectMirrored(t, map[string]*big.Int{
		"minReleaseDelay":      seconds(payoutshash.MinReleaseDelay),
		"maxReleaseDelay":      seconds(payoutshash.MaxReleaseDelay),
		"minPayoutChangeDelay": seconds(payoutshash.MinPayoutChangeDelay),
		"maxPayoutChangeDelay": seconds(payoutshash.MaxPayoutChangeDelay),
		"postingLimitWindow":   seconds(payoutshash.PostingLimitWindow),
		"maxPostingsPerCall":   big.NewInt(payoutshash.MaxPostingsPerCall),
		"lockSlots":            big.NewInt(payoutshash.LockSlots),
		"maxRelayFee":          big.NewInt(payoutshash.MaxRelayFee),
	}, vectors.Limits)
}
