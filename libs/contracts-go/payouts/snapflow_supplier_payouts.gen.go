// Code generated via abigen V2 - DO NOT EDIT.
// This file is a generated binding and any manual changes will be lost.

package payouts

import (
	"bytes"
	"errors"
	"math/big"

	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/accounts/abi/bind/v2"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
)

// Reference imports to suppress errors if they are not otherwise used.
var (
	_ = bytes.Equal
	_ = errors.New
	_ = big.NewInt
	_ = common.Big1
	_ = types.BloomLookup
	_ = abi.ConvertType
)

// HostEarningsSummary is an auto generated low-level Go binding around an user-defined struct.
type HostEarningsSummary struct {
	Locked         *big.Int
	Available      *big.Int
	NextUnlockAt   uint64
	PostedTotal    *big.Int
	WithdrawnTotal *big.Int
}

// HostWithdrawal is an auto generated low-level Go binding around an user-defined struct.
type HostWithdrawal struct {
	Host     common.Address
	Relayer  common.Address
	RelayFee *big.Int
	Nonce    *big.Int
	Deadline *big.Int
}

// PayoutAddress is an auto generated low-level Go binding around an user-defined struct.
type PayoutAddress struct {
	Host     common.Address
	Payout   common.Address
	Nonce    *big.Int
	Deadline *big.Int
}

// PayoutPin is an auto generated low-level Go binding around an user-defined struct.
type PayoutPin struct {
	Current     common.Address
	EffectiveAt uint64
	Pending     common.Address
}

// PayoutsRoles is an auto generated low-level Go binding around an user-defined struct.
type PayoutsRoles struct {
	Admin    common.Address
	Treasury common.Address
	Poster   common.Address
	Guardian common.Address
}

// PayoutsWindows is an auto generated low-level Go binding around an user-defined struct.
type PayoutsWindows struct {
	ReleaseDelay      uint64
	PayoutChangeDelay uint64
}

// Posting is an auto generated low-level Go binding around an user-defined struct.
type Posting struct {
	Host   common.Address
	Amount *big.Int
}

// PostingLimit is an auto generated low-level Go binding around an user-defined struct.
type PostingLimit struct {
	Daily *big.Int
	Used  *big.Int
	Epoch uint64
}

// SnapflowSupplierPayoutsMetaData contains all meta data concerning the SnapflowSupplierPayouts contract.
var SnapflowSupplierPayoutsMetaData = bind.MetaData{
	ABI: "[{\"type\":\"constructor\",\"inputs\":[{\"name\":\"token_\",\"type\":\"address\",\"internalType\":\"contractIERC20\"},{\"name\":\"roles\",\"type\":\"tuple\",\"internalType\":\"structPayoutsRoles\",\"components\":[{\"name\":\"admin\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"treasury\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"poster\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"guardian\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"name\":\"windows\",\"type\":\"tuple\",\"internalType\":\"structPayoutsWindows\",\"components\":[{\"name\":\"releaseDelay\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"payoutChangeDelay\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"name\":\"dailyPostingLimit\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"DEFAULT_ADMIN_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"GUARDIAN_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"POSTER_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"cancelPayoutChange\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"domainSeparator\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"eip712Domain\",\"inputs\":[],\"outputs\":[{\"name\":\"fields\",\"type\":\"bytes1\",\"internalType\":\"bytes1\"},{\"name\":\"name\",\"type\":\"string\",\"internalType\":\"string\"},{\"name\":\"version\",\"type\":\"string\",\"internalType\":\"string\"},{\"name\":\"chainId\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"verifyingContract\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"salt\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"extensions\",\"type\":\"uint256[]\",\"internalType\":\"uint256[]\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"freeMargin\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"getRoleAdmin\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"grantRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"hasRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"hostEarningsMany\",\"inputs\":[{\"name\":\"hosts\",\"type\":\"address[]\",\"internalType\":\"address[]\"}],\"outputs\":[{\"name\":\"summaries\",\"type\":\"tuple[]\",\"internalType\":\"structHostEarningsSummary[]\",\"components\":[{\"name\":\"locked\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"available\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"nextUnlockAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"postedTotal\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"withdrawnTotal\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"hostEarningsOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structHostEarningsSummary\",\"components\":[{\"name\":\"locked\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"available\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"nextUnlockAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"postedTotal\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"withdrawnTotal\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"lowerPostingLimit\",\"inputs\":[{\"name\":\"daily\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"nonces\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"outstanding\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"payoutChangeDelay\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"payoutOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structPayoutPin\",\"components\":[{\"name\":\"current\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"effectiveAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"pending\",\"type\":\"address\",\"internalType\":\"address\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"postEarnings\",\"inputs\":[{\"name\":\"postings\",\"type\":\"tuple[]\",\"internalType\":\"structPosting[]\",\"components\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]},{\"name\":\"collectionRef\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"posted\",\"inputs\":[{\"name\":\"collectionRef\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"postingLimit\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structPostingLimit\",\"components\":[{\"name\":\"daily\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"used\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"epoch\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"reduceLocked\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"reason\",\"type\":\"uint8\",\"internalType\":\"enumReductionReason\"},{\"name\":\"ref\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[{\"name\":\"reduced\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"releaseDelay\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"renounceRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"revokeRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setPayoutAddressWithSig\",\"inputs\":[{\"name\":\"change\",\"type\":\"tuple\",\"internalType\":\"structPayoutAddress\",\"components\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setPostingLimit\",\"inputs\":[{\"name\":\"daily\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setTreasury\",\"inputs\":[{\"name\":\"treasury_\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"supportsInterface\",\"inputs\":[{\"name\":\"interfaceId\",\"type\":\"bytes4\",\"internalType\":\"bytes4\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"token\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"address\",\"internalType\":\"contractIERC20\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"treasury\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"address\",\"internalType\":\"address\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"withdrawHost\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"withdrawHostWithSig\",\"inputs\":[{\"name\":\"withdrawal\",\"type\":\"tuple\",\"internalType\":\"structHostWithdrawal\",\"components\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"withdrawMargin\",\"inputs\":[{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"event\",\"name\":\"EIP712DomainChanged\",\"inputs\":[],\"anonymous\":false},{\"type\":\"event\",\"name\":\"EarningsPosted\",\"inputs\":[{\"name\":\"collectionRef\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"count\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"},{\"name\":\"total\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"EarningsReduced\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"reason\",\"type\":\"uint8\",\"indexed\":false,\"internalType\":\"enumReductionReason\"},{\"name\":\"ref\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"HostWithdrawn\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"MarginWithdrawn\",\"inputs\":[{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"},{\"name\":\"outstanding\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutAddressSet\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutChangeCancelled\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"pending\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutChangeScheduled\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"current\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"},{\"name\":\"pending\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"},{\"name\":\"effectiveAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PostingLimitSet\",\"inputs\":[{\"name\":\"by\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"daily\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PostingRecorded\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"unlockAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"},{\"name\":\"collectionRef\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RelayFeePaid\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"relayer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"fee\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleAdminChanged\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"previousAdminRole\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"newAdminRole\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleGranted\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"sender\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleRevoked\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"sender\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"TreasurySet\",\"inputs\":[{\"name\":\"previous\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"treasury\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"error\",\"name\":\"AccessControlBadConfirmation\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"AccessControlUnauthorizedAccount\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"neededRole\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"type\":\"error\",\"name\":\"AdminRoleLocked\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"CollectionAlreadyPosted\",\"inputs\":[{\"name\":\"collectionRef\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"type\":\"error\",\"name\":\"ExpiredSignature\",\"inputs\":[{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InsufficientCollected\",\"inputs\":[{\"name\":\"available\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"requested\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InvalidNonce\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"expectedNonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InvalidPayout\",\"inputs\":[{\"name\":\"payout\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidRoles\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidShortString\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidSignature\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidTreasury\",\"inputs\":[{\"name\":\"treasury\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidWindow\",\"inputs\":[{\"name\":\"window\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"MarginExceedsFree\",\"inputs\":[{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"free\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"NoPayoutChangePending\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NoPostings\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"NotCurrentPayout\",\"inputs\":[{\"name\":\"caller\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NotTreasury\",\"inputs\":[{\"name\":\"caller\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NothingLocked\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NothingToWithdraw\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"PayoutNotPinned\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"PayoutUnchanged\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"PosterHalted\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"PostingLimitExceeded\",\"inputs\":[{\"name\":\"requested\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"remaining\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"PostingLimitNotLowered\",\"inputs\":[{\"name\":\"daily\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"current\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]},{\"type\":\"error\",\"name\":\"ReentrancyGuardReentrantCall\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"RelayFeeTooHigh\",\"inputs\":[{\"name\":\"relayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"maxRelayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"SafeCastOverflowedUintDowncast\",\"inputs\":[{\"name\":\"bits\",\"type\":\"uint8\",\"internalType\":\"uint8\"},{\"name\":\"value\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"SafeERC20FailedOperation\",\"inputs\":[{\"name\":\"token\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"StringTooLong\",\"inputs\":[{\"name\":\"str\",\"type\":\"string\",\"internalType\":\"string\"}]},{\"type\":\"error\",\"name\":\"TooManyPostings\",\"inputs\":[{\"name\":\"count\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"maxCount\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"ZeroAddress\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"ZeroAmount\",\"inputs\":[]}]",
	ID:  "SnapflowSupplierPayouts",
}

// SnapflowSupplierPayouts is an auto generated Go binding around an Ethereum contract.
type SnapflowSupplierPayouts struct {
	abi abi.ABI
}

// GetABI returns the ABI associated with this contract binding.
func (c *SnapflowSupplierPayouts) GetABI() abi.ABI {
	return c.abi
}

// NewSnapflowSupplierPayouts creates a new instance of SnapflowSupplierPayouts.
func NewSnapflowSupplierPayouts() *SnapflowSupplierPayouts {
	parsed, err := SnapflowSupplierPayoutsMetaData.ParseABI()
	if err != nil {
		panic(errors.New("invalid ABI: " + err.Error()))
	}
	return &SnapflowSupplierPayouts{abi: *parsed}
}

// Instance creates a wrapper for a deployed contract instance at the given address.
// Use this to create the instance object passed to abigen v2 library functions Call, Transact, etc.
func (c *SnapflowSupplierPayouts) Instance(backend bind.ContractBackend, addr common.Address) *bind.BoundContract {
	return bind.NewBoundContract(addr, c.abi, backend, backend, backend)
}

// PackConstructor is the Go binding used to pack the parameters required for
// contract deployment.
//
// Solidity: constructor(address token_, (address,address,address,address) roles, (uint64,uint64) windows, uint128 dailyPostingLimit) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackConstructor(token_ common.Address, roles PayoutsRoles, windows PayoutsWindows, dailyPostingLimit *big.Int) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("", token_, roles, windows, dailyPostingLimit)
	if err != nil {
		panic(err)
	}
	return enc
}

// PackDEFAULTADMINROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa217fddf.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackDEFAULTADMINROLE() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("DEFAULT_ADMIN_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackDEFAULTADMINROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa217fddf.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackDEFAULTADMINROLE() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("DEFAULT_ADMIN_ROLE")
}

// UnpackDEFAULTADMINROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xa217fddf.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackDEFAULTADMINROLE(data []byte) ([32]byte, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("DEFAULT_ADMIN_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackGUARDIANROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x24ea54f4.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function GUARDIAN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackGUARDIANROLE() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("GUARDIAN_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackGUARDIANROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x24ea54f4.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function GUARDIAN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackGUARDIANROLE() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("GUARDIAN_ROLE")
}

// UnpackGUARDIANROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x24ea54f4.
//
// Solidity: function GUARDIAN_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackGUARDIANROLE(data []byte) ([32]byte, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("GUARDIAN_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackPOSTERROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd1c92d2c.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function POSTER_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPOSTERROLE() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("POSTER_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPOSTERROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd1c92d2c.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function POSTER_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPOSTERROLE() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("POSTER_ROLE")
}

// UnpackPOSTERROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xd1c92d2c.
//
// Solidity: function POSTER_ROLE() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPOSTERROLE(data []byte) ([32]byte, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("POSTER_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackCancelPayoutChange is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x23da5ffa.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function cancelPayoutChange(address host) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackCancelPayoutChange(host common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("cancelPayoutChange", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCancelPayoutChange is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x23da5ffa.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function cancelPayoutChange(address host) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackCancelPayoutChange(host common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("cancelPayoutChange", host)
}

// PackDomainSeparator is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf698da25.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function domainSeparator() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackDomainSeparator() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("domainSeparator")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackDomainSeparator is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf698da25.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function domainSeparator() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackDomainSeparator() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("domainSeparator")
}

// UnpackDomainSeparator is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xf698da25.
//
// Solidity: function domainSeparator() view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackDomainSeparator(data []byte) ([32]byte, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("domainSeparator", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackEip712Domain is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x84b0196e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackEip712Domain() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("eip712Domain")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackEip712Domain is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x84b0196e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackEip712Domain() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("eip712Domain")
}

// Eip712DomainOutput serves as a container for the return parameters of contract
// method Eip712Domain.
type Eip712DomainOutput struct {
	Fields            [1]byte
	Name              string
	Version           string
	ChainId           *big.Int
	VerifyingContract common.Address
	Salt              [32]byte
	Extensions        []*big.Int
}

// UnpackEip712Domain is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x84b0196e.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackEip712Domain(data []byte) (Eip712DomainOutput, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("eip712Domain", data)
	outstruct := new(Eip712DomainOutput)
	if err != nil {
		return *outstruct, err
	}
	outstruct.Fields = *abi.ConvertType(out[0], new([1]byte)).(*[1]byte)
	outstruct.Name = *abi.ConvertType(out[1], new(string)).(*string)
	outstruct.Version = *abi.ConvertType(out[2], new(string)).(*string)
	outstruct.ChainId = abi.ConvertType(out[3], new(big.Int)).(*big.Int)
	outstruct.VerifyingContract = *abi.ConvertType(out[4], new(common.Address)).(*common.Address)
	outstruct.Salt = *abi.ConvertType(out[5], new([32]byte)).(*[32]byte)
	outstruct.Extensions = *abi.ConvertType(out[6], new([]*big.Int)).(*[]*big.Int)
	return *outstruct, nil
}

// PackFreeMargin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x61383805.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function freeMargin() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackFreeMargin() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("freeMargin")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackFreeMargin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x61383805.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function freeMargin() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackFreeMargin() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("freeMargin")
}

// UnpackFreeMargin is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x61383805.
//
// Solidity: function freeMargin() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackFreeMargin(data []byte) (*big.Int, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("freeMargin", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackGetRoleAdmin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x248a9ca3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackGetRoleAdmin(role [32]byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("getRoleAdmin", role)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackGetRoleAdmin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x248a9ca3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackGetRoleAdmin(role [32]byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("getRoleAdmin", role)
}

// UnpackGetRoleAdmin is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x248a9ca3.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackGetRoleAdmin(data []byte) ([32]byte, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("getRoleAdmin", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackGrantRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f2ff15d.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function grantRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackGrantRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("grantRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackGrantRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f2ff15d.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function grantRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackGrantRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("grantRole", role, account)
}

// PackHasRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x91d14854.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackHasRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("hasRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHasRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x91d14854.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackHasRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("hasRole", role, account)
}

// UnpackHasRole is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x91d14854.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackHasRole(data []byte) (bool, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("hasRole", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackHostEarningsMany is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1a52b41f.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hostEarningsMany(address[] hosts) view returns((uint128,uint128,uint64,uint256,uint256)[] summaries)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackHostEarningsMany(hosts []common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("hostEarningsMany", hosts)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHostEarningsMany is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1a52b41f.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hostEarningsMany(address[] hosts) view returns((uint128,uint128,uint64,uint256,uint256)[] summaries)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackHostEarningsMany(hosts []common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("hostEarningsMany", hosts)
}

// UnpackHostEarningsMany is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x1a52b41f.
//
// Solidity: function hostEarningsMany(address[] hosts) view returns((uint128,uint128,uint64,uint256,uint256)[] summaries)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackHostEarningsMany(data []byte) ([]HostEarningsSummary, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("hostEarningsMany", data)
	if err != nil {
		return *new([]HostEarningsSummary), err
	}
	out0 := *abi.ConvertType(out[0], new([]HostEarningsSummary)).(*[]HostEarningsSummary)
	return out0, nil
}

// PackHostEarningsOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x55cd172b.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hostEarningsOf(address host) view returns((uint128,uint128,uint64,uint256,uint256))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackHostEarningsOf(host common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("hostEarningsOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHostEarningsOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x55cd172b.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hostEarningsOf(address host) view returns((uint128,uint128,uint64,uint256,uint256))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackHostEarningsOf(host common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("hostEarningsOf", host)
}

// UnpackHostEarningsOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x55cd172b.
//
// Solidity: function hostEarningsOf(address host) view returns((uint128,uint128,uint64,uint256,uint256))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackHostEarningsOf(data []byte) (HostEarningsSummary, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("hostEarningsOf", data)
	if err != nil {
		return *new(HostEarningsSummary), err
	}
	out0 := *abi.ConvertType(out[0], new(HostEarningsSummary)).(*HostEarningsSummary)
	return out0, nil
}

// PackLowerPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x17c9ddc2.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function lowerPostingLimit(uint128 daily) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackLowerPostingLimit(daily *big.Int) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("lowerPostingLimit", daily)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackLowerPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x17c9ddc2.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function lowerPostingLimit(uint128 daily) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackLowerPostingLimit(daily *big.Int) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("lowerPostingLimit", daily)
}

// PackNonces is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7ecebe00.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function nonces(address host) view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackNonces(host common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("nonces", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackNonces is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7ecebe00.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function nonces(address host) view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackNonces(host common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("nonces", host)
}

// UnpackNonces is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x7ecebe00.
//
// Solidity: function nonces(address host) view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNonces(data []byte) (*big.Int, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("nonces", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackOutstanding is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe50d33e3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function outstanding() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackOutstanding() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("outstanding")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackOutstanding is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe50d33e3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function outstanding() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackOutstanding() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("outstanding")
}

// UnpackOutstanding is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xe50d33e3.
//
// Solidity: function outstanding() view returns(uint256)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackOutstanding(data []byte) (*big.Int, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("outstanding", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackPayoutChangeDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x92c12c75.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPayoutChangeDelay() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("payoutChangeDelay")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPayoutChangeDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x92c12c75.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPayoutChangeDelay() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("payoutChangeDelay")
}

// UnpackPayoutChangeDelay is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x92c12c75.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutChangeDelay(data []byte) (uint64, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("payoutChangeDelay", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackPayoutOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6da61d1e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPayoutOf(host common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("payoutOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPayoutOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6da61d1e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPayoutOf(host common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("payoutOf", host)
}

// UnpackPayoutOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x6da61d1e.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutOf(data []byte) (PayoutPin, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("payoutOf", data)
	if err != nil {
		return *new(PayoutPin), err
	}
	out0 := *abi.ConvertType(out[0], new(PayoutPin)).(*PayoutPin)
	return out0, nil
}

// PackPostEarnings is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x30ebb0fb.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function postEarnings((address,uint128)[] postings, bytes32 collectionRef) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPostEarnings(postings []Posting, collectionRef [32]byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("postEarnings", postings, collectionRef)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPostEarnings is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x30ebb0fb.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function postEarnings((address,uint128)[] postings, bytes32 collectionRef) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPostEarnings(postings []Posting, collectionRef [32]byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("postEarnings", postings, collectionRef)
}

// PackPosted is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa3d96a00.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function posted(bytes32 collectionRef) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPosted(collectionRef [32]byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("posted", collectionRef)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPosted is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa3d96a00.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function posted(bytes32 collectionRef) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPosted(collectionRef [32]byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("posted", collectionRef)
}

// UnpackPosted is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xa3d96a00.
//
// Solidity: function posted(bytes32 collectionRef) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPosted(data []byte) (bool, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("posted", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2d95b0eb.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function postingLimit() view returns((uint128,uint128,uint64))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackPostingLimit() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("postingLimit")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2d95b0eb.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function postingLimit() view returns((uint128,uint128,uint64))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackPostingLimit() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("postingLimit")
}

// UnpackPostingLimit is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x2d95b0eb.
//
// Solidity: function postingLimit() view returns((uint128,uint128,uint64))
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPostingLimit(data []byte) (PostingLimit, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("postingLimit", data)
	if err != nil {
		return *new(PostingLimit), err
	}
	out0 := *abi.ConvertType(out[0], new(PostingLimit)).(*PostingLimit)
	return out0, nil
}

// PackReduceLocked is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x68dc917d.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function reduceLocked(address host, uint128 amount, uint8 reason, bytes32 ref) returns(uint128 reduced)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackReduceLocked(host common.Address, amount *big.Int, reason uint8, ref [32]byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("reduceLocked", host, amount, reason, ref)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackReduceLocked is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x68dc917d.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function reduceLocked(address host, uint128 amount, uint8 reason, bytes32 ref) returns(uint128 reduced)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackReduceLocked(host common.Address, amount *big.Int, reason uint8, ref [32]byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("reduceLocked", host, amount, reason, ref)
}

// UnpackReduceLocked is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x68dc917d.
//
// Solidity: function reduceLocked(address host, uint128 amount, uint8 reason, bytes32 ref) returns(uint128 reduced)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackReduceLocked(data []byte) (*big.Int, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("reduceLocked", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackReleaseDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7195bf23.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function releaseDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackReleaseDelay() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("releaseDelay")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackReleaseDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7195bf23.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function releaseDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackReleaseDelay() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("releaseDelay")
}

// UnpackReleaseDelay is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x7195bf23.
//
// Solidity: function releaseDelay() view returns(uint64)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackReleaseDelay(data []byte) (uint64, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("releaseDelay", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackRenounceRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x36568abe.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function renounceRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackRenounceRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("renounceRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRenounceRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x36568abe.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function renounceRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackRenounceRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("renounceRole", role, account)
}

// PackRevokeRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd547741f.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function revokeRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackRevokeRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("revokeRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRevokeRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd547741f.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function revokeRole(bytes32 role, address account) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackRevokeRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("revokeRole", role, account)
}

// PackSetPayoutAddressWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5c09730e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setPayoutAddressWithSig((address,address,uint256,uint256) change, bytes signature) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackSetPayoutAddressWithSig(change PayoutAddress, signature []byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("setPayoutAddressWithSig", change, signature)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetPayoutAddressWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5c09730e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setPayoutAddressWithSig((address,address,uint256,uint256) change, bytes signature) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackSetPayoutAddressWithSig(change PayoutAddress, signature []byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("setPayoutAddressWithSig", change, signature)
}

// PackSetPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfae1e66b.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setPostingLimit(uint128 daily) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackSetPostingLimit(daily *big.Int) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("setPostingLimit", daily)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetPostingLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfae1e66b.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setPostingLimit(uint128 daily) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackSetPostingLimit(daily *big.Int) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("setPostingLimit", daily)
}

// PackSetTreasury is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf0f44260.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setTreasury(address treasury_) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackSetTreasury(treasury common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("setTreasury", treasury)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetTreasury is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf0f44260.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setTreasury(address treasury_) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackSetTreasury(treasury common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("setTreasury", treasury)
}

// PackSupportsInterface is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x01ffc9a7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackSupportsInterface(interfaceId [4]byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("supportsInterface", interfaceId)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSupportsInterface is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x01ffc9a7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackSupportsInterface(interfaceId [4]byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("supportsInterface", interfaceId)
}

// UnpackSupportsInterface is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x01ffc9a7.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackSupportsInterface(data []byte) (bool, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("supportsInterface", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackToken is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfc0c546a.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function token() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackToken() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("token")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackToken is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfc0c546a.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function token() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackToken() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("token")
}

// UnpackToken is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xfc0c546a.
//
// Solidity: function token() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackToken(data []byte) (common.Address, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("token", data)
	if err != nil {
		return *new(common.Address), err
	}
	out0 := *abi.ConvertType(out[0], new(common.Address)).(*common.Address)
	return out0, nil
}

// PackTreasury is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x61d027b3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function treasury() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackTreasury() []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("treasury")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackTreasury is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x61d027b3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function treasury() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackTreasury() ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("treasury")
}

// UnpackTreasury is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x61d027b3.
//
// Solidity: function treasury() view returns(address)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackTreasury(data []byte) (common.Address, error) {
	out, err := snapflowSupplierPayouts.abi.Unpack("treasury", data)
	if err != nil {
		return *new(common.Address), err
	}
	out0 := *abi.ConvertType(out[0], new(common.Address)).(*common.Address)
	return out0, nil
}

// PackWithdrawHost is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10f614f9.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawHost(address host) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackWithdrawHost(host common.Address) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("withdrawHost", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawHost is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10f614f9.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawHost(address host) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackWithdrawHost(host common.Address) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("withdrawHost", host)
}

// PackWithdrawHostWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb2323db.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawHostWithSig((address,address,uint256,uint256,uint256) withdrawal, bytes signature) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackWithdrawHostWithSig(withdrawal HostWithdrawal, signature []byte) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("withdrawHostWithSig", withdrawal, signature)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawHostWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb2323db.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawHostWithSig((address,address,uint256,uint256,uint256) withdrawal, bytes signature) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackWithdrawHostWithSig(withdrawal HostWithdrawal, signature []byte) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("withdrawHostWithSig", withdrawal, signature)
}

// PackWithdrawMargin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x0cea7534.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawMargin(uint256 amount) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) PackWithdrawMargin(amount *big.Int) []byte {
	enc, err := snapflowSupplierPayouts.abi.Pack("withdrawMargin", amount)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawMargin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x0cea7534.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawMargin(uint256 amount) returns()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) TryPackWithdrawMargin(amount *big.Int) ([]byte, error) {
	return snapflowSupplierPayouts.abi.Pack("withdrawMargin", amount)
}

// SnapflowSupplierPayoutsEIP712DomainChanged represents a EIP712DomainChanged event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsEIP712DomainChanged struct {
	Raw *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsEIP712DomainChangedEventName = "EIP712DomainChanged"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsEIP712DomainChanged) ContractEventName() string {
	return SnapflowSupplierPayoutsEIP712DomainChangedEventName
}

// UnpackEIP712DomainChangedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event EIP712DomainChanged()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackEIP712DomainChangedEvent(log *types.Log) (*SnapflowSupplierPayoutsEIP712DomainChanged, error) {
	event := "EIP712DomainChanged"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsEIP712DomainChanged)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsEarningsPosted represents a EarningsPosted event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsEarningsPosted struct {
	CollectionRef [32]byte
	Count         *big.Int
	Total         *big.Int
	Raw           *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsEarningsPostedEventName = "EarningsPosted"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsEarningsPosted) ContractEventName() string {
	return SnapflowSupplierPayoutsEarningsPostedEventName
}

// UnpackEarningsPostedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event EarningsPosted(bytes32 indexed collectionRef, uint256 count, uint256 total)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackEarningsPostedEvent(log *types.Log) (*SnapflowSupplierPayoutsEarningsPosted, error) {
	event := "EarningsPosted"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsEarningsPosted)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsEarningsReduced represents a EarningsReduced event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsEarningsReduced struct {
	Host   common.Address
	Amount *big.Int
	Reason uint8
	Ref    [32]byte
	Raw    *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsEarningsReducedEventName = "EarningsReduced"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsEarningsReduced) ContractEventName() string {
	return SnapflowSupplierPayoutsEarningsReducedEventName
}

// UnpackEarningsReducedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event EarningsReduced(address indexed host, uint128 amount, uint8 reason, bytes32 indexed ref)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackEarningsReducedEvent(log *types.Log) (*SnapflowSupplierPayoutsEarningsReduced, error) {
	event := "EarningsReduced"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsEarningsReduced)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsHostWithdrawn represents a HostWithdrawn event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsHostWithdrawn struct {
	Host   common.Address
	Payout common.Address
	Amount *big.Int
	Raw    *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsHostWithdrawnEventName = "HostWithdrawn"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsHostWithdrawn) ContractEventName() string {
	return SnapflowSupplierPayoutsHostWithdrawnEventName
}

// UnpackHostWithdrawnEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event HostWithdrawn(address indexed host, address indexed payout, uint256 amount)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackHostWithdrawnEvent(log *types.Log) (*SnapflowSupplierPayoutsHostWithdrawn, error) {
	event := "HostWithdrawn"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsHostWithdrawn)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsMarginWithdrawn represents a MarginWithdrawn event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsMarginWithdrawn struct {
	Amount      *big.Int
	Outstanding *big.Int
	Raw         *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsMarginWithdrawnEventName = "MarginWithdrawn"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsMarginWithdrawn) ContractEventName() string {
	return SnapflowSupplierPayoutsMarginWithdrawnEventName
}

// UnpackMarginWithdrawnEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event MarginWithdrawn(uint256 amount, uint256 outstanding)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackMarginWithdrawnEvent(log *types.Log) (*SnapflowSupplierPayoutsMarginWithdrawn, error) {
	event := "MarginWithdrawn"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsMarginWithdrawn)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsPayoutAddressSet represents a PayoutAddressSet event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPayoutAddressSet struct {
	Host   common.Address
	Payout common.Address
	Raw    *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsPayoutAddressSetEventName = "PayoutAddressSet"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsPayoutAddressSet) ContractEventName() string {
	return SnapflowSupplierPayoutsPayoutAddressSetEventName
}

// UnpackPayoutAddressSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutAddressSet(address indexed host, address indexed payout)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutAddressSetEvent(log *types.Log) (*SnapflowSupplierPayoutsPayoutAddressSet, error) {
	event := "PayoutAddressSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsPayoutAddressSet)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsPayoutChangeCancelled represents a PayoutChangeCancelled event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPayoutChangeCancelled struct {
	Host    common.Address
	Pending common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsPayoutChangeCancelledEventName = "PayoutChangeCancelled"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsPayoutChangeCancelled) ContractEventName() string {
	return SnapflowSupplierPayoutsPayoutChangeCancelledEventName
}

// UnpackPayoutChangeCancelledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutChangeCancelled(address indexed host, address pending)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutChangeCancelledEvent(log *types.Log) (*SnapflowSupplierPayoutsPayoutChangeCancelled, error) {
	event := "PayoutChangeCancelled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsPayoutChangeCancelled)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsPayoutChangeScheduled represents a PayoutChangeScheduled event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPayoutChangeScheduled struct {
	Host        common.Address
	Current     common.Address
	Pending     common.Address
	EffectiveAt uint64
	Raw         *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsPayoutChangeScheduledEventName = "PayoutChangeScheduled"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsPayoutChangeScheduled) ContractEventName() string {
	return SnapflowSupplierPayoutsPayoutChangeScheduledEventName
}

// UnpackPayoutChangeScheduledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutChangeScheduled(address indexed host, address current, address pending, uint64 effectiveAt)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutChangeScheduledEvent(log *types.Log) (*SnapflowSupplierPayoutsPayoutChangeScheduled, error) {
	event := "PayoutChangeScheduled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsPayoutChangeScheduled)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsPostingLimitSet represents a PostingLimitSet event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPostingLimitSet struct {
	By    common.Address
	Daily *big.Int
	Raw   *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsPostingLimitSetEventName = "PostingLimitSet"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsPostingLimitSet) ContractEventName() string {
	return SnapflowSupplierPayoutsPostingLimitSetEventName
}

// UnpackPostingLimitSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PostingLimitSet(address indexed by, uint128 daily)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPostingLimitSetEvent(log *types.Log) (*SnapflowSupplierPayoutsPostingLimitSet, error) {
	event := "PostingLimitSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsPostingLimitSet)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsPostingRecorded represents a PostingRecorded event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPostingRecorded struct {
	Host          common.Address
	Amount        *big.Int
	UnlockAt      uint64
	CollectionRef [32]byte
	Raw           *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsPostingRecordedEventName = "PostingRecorded"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsPostingRecorded) ContractEventName() string {
	return SnapflowSupplierPayoutsPostingRecordedEventName
}

// UnpackPostingRecordedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PostingRecorded(address indexed host, uint128 amount, uint64 unlockAt, bytes32 indexed collectionRef)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPostingRecordedEvent(log *types.Log) (*SnapflowSupplierPayoutsPostingRecorded, error) {
	event := "PostingRecorded"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsPostingRecorded)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsRelayFeePaid represents a RelayFeePaid event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsRelayFeePaid struct {
	Host    common.Address
	Relayer common.Address
	Fee     *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsRelayFeePaidEventName = "RelayFeePaid"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsRelayFeePaid) ContractEventName() string {
	return SnapflowSupplierPayoutsRelayFeePaidEventName
}

// UnpackRelayFeePaidEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RelayFeePaid(address indexed host, address indexed relayer, uint256 fee)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackRelayFeePaidEvent(log *types.Log) (*SnapflowSupplierPayoutsRelayFeePaid, error) {
	event := "RelayFeePaid"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsRelayFeePaid)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsRoleAdminChanged represents a RoleAdminChanged event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsRoleAdminChanged struct {
	Role              [32]byte
	PreviousAdminRole [32]byte
	NewAdminRole      [32]byte
	Raw               *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsRoleAdminChangedEventName = "RoleAdminChanged"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsRoleAdminChanged) ContractEventName() string {
	return SnapflowSupplierPayoutsRoleAdminChangedEventName
}

// UnpackRoleAdminChangedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleAdminChanged(bytes32 indexed role, bytes32 indexed previousAdminRole, bytes32 indexed newAdminRole)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackRoleAdminChangedEvent(log *types.Log) (*SnapflowSupplierPayoutsRoleAdminChanged, error) {
	event := "RoleAdminChanged"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsRoleAdminChanged)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsRoleGranted represents a RoleGranted event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsRoleGranted struct {
	Role    [32]byte
	Account common.Address
	Sender  common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsRoleGrantedEventName = "RoleGranted"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsRoleGranted) ContractEventName() string {
	return SnapflowSupplierPayoutsRoleGrantedEventName
}

// UnpackRoleGrantedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackRoleGrantedEvent(log *types.Log) (*SnapflowSupplierPayoutsRoleGranted, error) {
	event := "RoleGranted"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsRoleGranted)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsRoleRevoked represents a RoleRevoked event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsRoleRevoked struct {
	Role    [32]byte
	Account common.Address
	Sender  common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsRoleRevokedEventName = "RoleRevoked"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsRoleRevoked) ContractEventName() string {
	return SnapflowSupplierPayoutsRoleRevokedEventName
}

// UnpackRoleRevokedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackRoleRevokedEvent(log *types.Log) (*SnapflowSupplierPayoutsRoleRevoked, error) {
	event := "RoleRevoked"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsRoleRevoked)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowSupplierPayoutsTreasurySet represents a TreasurySet event raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsTreasurySet struct {
	Previous common.Address
	Treasury common.Address
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowSupplierPayoutsTreasurySetEventName = "TreasurySet"

// ContractEventName returns the user-defined event name.
func (SnapflowSupplierPayoutsTreasurySet) ContractEventName() string {
	return SnapflowSupplierPayoutsTreasurySetEventName
}

// UnpackTreasurySetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event TreasurySet(address indexed previous, address indexed treasury)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackTreasurySetEvent(log *types.Log) (*SnapflowSupplierPayoutsTreasurySet, error) {
	event := "TreasurySet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowSupplierPayouts.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowSupplierPayoutsTreasurySet)
	if len(log.Data) > 0 {
		if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowSupplierPayouts.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// UnpackError attempts to decode the provided error data using user-defined
// error definitions.
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackError(raw []byte) (any, error) {
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["AccessControlBadConfirmation"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackAccessControlBadConfirmationError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["AccessControlUnauthorizedAccount"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackAccessControlUnauthorizedAccountError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["AdminRoleLocked"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackAdminRoleLockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["CollectionAlreadyPosted"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackCollectionAlreadyPostedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["ExpiredSignature"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackExpiredSignatureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InsufficientCollected"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInsufficientCollectedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidNonce"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidNonceError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidPayout"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidPayoutError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidRoles"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidRolesError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidShortString"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidShortStringError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidSignature"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidSignatureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidTreasury"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidTreasuryError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["InvalidWindow"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackInvalidWindowError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["MarginExceedsFree"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackMarginExceedsFreeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NoPayoutChangePending"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNoPayoutChangePendingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NoPostings"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNoPostingsError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NotCurrentPayout"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNotCurrentPayoutError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NotTreasury"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNotTreasuryError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NothingLocked"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNothingLockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["NothingToWithdraw"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackNothingToWithdrawError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["PayoutNotPinned"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackPayoutNotPinnedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["PayoutUnchanged"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackPayoutUnchangedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["PosterHalted"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackPosterHaltedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["PostingLimitExceeded"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackPostingLimitExceededError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["PostingLimitNotLowered"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackPostingLimitNotLoweredError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["ReentrancyGuardReentrantCall"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackReentrancyGuardReentrantCallError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["RelayFeeTooHigh"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackRelayFeeTooHighError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["SafeCastOverflowedUintDowncast"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackSafeCastOverflowedUintDowncastError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["SafeERC20FailedOperation"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackSafeERC20FailedOperationError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["StringTooLong"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackStringTooLongError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["TooManyPostings"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackTooManyPostingsError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["ZeroAddress"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackZeroAddressError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowSupplierPayouts.abi.Errors["ZeroAmount"].ID.Bytes()[:4]) {
		return snapflowSupplierPayouts.UnpackZeroAmountError(raw[4:])
	}
	return nil, errors.New("Unknown error")
}

// SnapflowSupplierPayoutsAccessControlBadConfirmation represents a AccessControlBadConfirmation error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsAccessControlBadConfirmation struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccessControlBadConfirmation()
func SnapflowSupplierPayoutsAccessControlBadConfirmationErrorID() common.Hash {
	return common.HexToHash("0x6697b23232a647058342c0724fe7c415cab25915b54e5dbc03f233173d37b41c")
}

// UnpackAccessControlBadConfirmationError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccessControlBadConfirmation()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackAccessControlBadConfirmationError(raw []byte) (*SnapflowSupplierPayoutsAccessControlBadConfirmation, error) {
	out := new(SnapflowSupplierPayoutsAccessControlBadConfirmation)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "AccessControlBadConfirmation", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsAccessControlUnauthorizedAccount represents a AccessControlUnauthorizedAccount error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsAccessControlUnauthorizedAccount struct {
	Account    common.Address
	NeededRole [32]byte
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)
func SnapflowSupplierPayoutsAccessControlUnauthorizedAccountErrorID() common.Hash {
	return common.HexToHash("0xe2517d3fbfae6f8515ef5ff1ccedc3933ab0cbbda0b492c06eb54ad10ef03b3e")
}

// UnpackAccessControlUnauthorizedAccountError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackAccessControlUnauthorizedAccountError(raw []byte) (*SnapflowSupplierPayoutsAccessControlUnauthorizedAccount, error) {
	out := new(SnapflowSupplierPayoutsAccessControlUnauthorizedAccount)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "AccessControlUnauthorizedAccount", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsAdminRoleLocked represents a AdminRoleLocked error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsAdminRoleLocked struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AdminRoleLocked()
func SnapflowSupplierPayoutsAdminRoleLockedErrorID() common.Hash {
	return common.HexToHash("0xa8879b98d1cb82a332ca41abd4dbf0142d6b7ba4f2babcd28778fa53d70c7f53")
}

// UnpackAdminRoleLockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AdminRoleLocked()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackAdminRoleLockedError(raw []byte) (*SnapflowSupplierPayoutsAdminRoleLocked, error) {
	out := new(SnapflowSupplierPayoutsAdminRoleLocked)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "AdminRoleLocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsCollectionAlreadyPosted represents a CollectionAlreadyPosted error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsCollectionAlreadyPosted struct {
	CollectionRef [32]byte
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error CollectionAlreadyPosted(bytes32 collectionRef)
func SnapflowSupplierPayoutsCollectionAlreadyPostedErrorID() common.Hash {
	return common.HexToHash("0xa50dbe7b4389c3eadb8557d01619ae32dc7f09f464370e3364f602a28de9f265")
}

// UnpackCollectionAlreadyPostedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error CollectionAlreadyPosted(bytes32 collectionRef)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackCollectionAlreadyPostedError(raw []byte) (*SnapflowSupplierPayoutsCollectionAlreadyPosted, error) {
	out := new(SnapflowSupplierPayoutsCollectionAlreadyPosted)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "CollectionAlreadyPosted", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsExpiredSignature represents a ExpiredSignature error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsExpiredSignature struct {
	Deadline *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ExpiredSignature(uint256 deadline)
func SnapflowSupplierPayoutsExpiredSignatureErrorID() common.Hash {
	return common.HexToHash("0xbd2a913c6bb098c861ca28e76ade42011d5ec6108f1421b74e7cf569650752b7")
}

// UnpackExpiredSignatureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ExpiredSignature(uint256 deadline)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackExpiredSignatureError(raw []byte) (*SnapflowSupplierPayoutsExpiredSignature, error) {
	out := new(SnapflowSupplierPayoutsExpiredSignature)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "ExpiredSignature", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInsufficientCollected represents a InsufficientCollected error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInsufficientCollected struct {
	Available *big.Int
	Requested *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InsufficientCollected(uint256 available, uint256 requested)
func SnapflowSupplierPayoutsInsufficientCollectedErrorID() common.Hash {
	return common.HexToHash("0x1b070808b177761235a4a00b29149531c1a917714530d343a5b9be880fe16fb3")
}

// UnpackInsufficientCollectedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InsufficientCollected(uint256 available, uint256 requested)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInsufficientCollectedError(raw []byte) (*SnapflowSupplierPayoutsInsufficientCollected, error) {
	out := new(SnapflowSupplierPayoutsInsufficientCollected)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InsufficientCollected", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidNonce represents a InvalidNonce error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidNonce struct {
	Signer        common.Address
	Nonce         *big.Int
	ExpectedNonce *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidNonce(address signer, uint256 nonce, uint256 expectedNonce)
func SnapflowSupplierPayoutsInvalidNonceErrorID() common.Hash {
	return common.HexToHash("0x1d8af0461484465ef4aec86d7fb1856152513f0b7340c450682c488e40a7fe57")
}

// UnpackInvalidNonceError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidNonce(address signer, uint256 nonce, uint256 expectedNonce)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidNonceError(raw []byte) (*SnapflowSupplierPayoutsInvalidNonce, error) {
	out := new(SnapflowSupplierPayoutsInvalidNonce)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidNonce", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidPayout represents a InvalidPayout error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidPayout struct {
	Payout common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidPayout(address payout)
func SnapflowSupplierPayoutsInvalidPayoutErrorID() common.Hash {
	return common.HexToHash("0x5360a43bca02546148ef2b3543bf953087f5738bb778e29610f477bbc6c1f4c6")
}

// UnpackInvalidPayoutError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidPayout(address payout)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidPayoutError(raw []byte) (*SnapflowSupplierPayoutsInvalidPayout, error) {
	out := new(SnapflowSupplierPayoutsInvalidPayout)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidPayout", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidRoles represents a InvalidRoles error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidRoles struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidRoles()
func SnapflowSupplierPayoutsInvalidRolesErrorID() common.Hash {
	return common.HexToHash("0xe9d9f874734df39dba257291bf2678f0f8ac26ae90489eff033028946f248055")
}

// UnpackInvalidRolesError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidRoles()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidRolesError(raw []byte) (*SnapflowSupplierPayoutsInvalidRoles, error) {
	out := new(SnapflowSupplierPayoutsInvalidRoles)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidRoles", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidShortString represents a InvalidShortString error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidShortString struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidShortString()
func SnapflowSupplierPayoutsInvalidShortStringErrorID() common.Hash {
	return common.HexToHash("0xb3512b0c6163e5f0bafab72bb631b9d58cd7a731b082f910338aa21c83d5c274")
}

// UnpackInvalidShortStringError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidShortString()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidShortStringError(raw []byte) (*SnapflowSupplierPayoutsInvalidShortString, error) {
	out := new(SnapflowSupplierPayoutsInvalidShortString)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidShortString", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidSignature represents a InvalidSignature error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidSignature struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidSignature(address signer)
func SnapflowSupplierPayoutsInvalidSignatureErrorID() common.Hash {
	return common.HexToHash("0xd855c4f4d7a9aef9d1b6f49c25339cf5cd471e30830c8071f7b5024985e5abcd")
}

// UnpackInvalidSignatureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidSignature(address signer)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidSignatureError(raw []byte) (*SnapflowSupplierPayoutsInvalidSignature, error) {
	out := new(SnapflowSupplierPayoutsInvalidSignature)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidSignature", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidTreasury represents a InvalidTreasury error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidTreasury struct {
	Treasury common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidTreasury(address treasury)
func SnapflowSupplierPayoutsInvalidTreasuryErrorID() common.Hash {
	return common.HexToHash("0x256637fa2511f899e386fed3100ce1b29d83c8d3f6d5f0f81fb5f8071d533988")
}

// UnpackInvalidTreasuryError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidTreasury(address treasury)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidTreasuryError(raw []byte) (*SnapflowSupplierPayoutsInvalidTreasury, error) {
	out := new(SnapflowSupplierPayoutsInvalidTreasury)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidTreasury", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsInvalidWindow represents a InvalidWindow error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsInvalidWindow struct {
	Window uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidWindow(uint64 window)
func SnapflowSupplierPayoutsInvalidWindowErrorID() common.Hash {
	return common.HexToHash("0x061f34740d557421320f1338942eb7d75a42d41169206397bbd74727ab18c7a1")
}

// UnpackInvalidWindowError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidWindow(uint64 window)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackInvalidWindowError(raw []byte) (*SnapflowSupplierPayoutsInvalidWindow, error) {
	out := new(SnapflowSupplierPayoutsInvalidWindow)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "InvalidWindow", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsMarginExceedsFree represents a MarginExceedsFree error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsMarginExceedsFree struct {
	Amount *big.Int
	Free   *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error MarginExceedsFree(uint256 amount, uint256 free)
func SnapflowSupplierPayoutsMarginExceedsFreeErrorID() common.Hash {
	return common.HexToHash("0x866d6277748f5ec005a60231fa27e50b6ce0ab378877fcf099faebea0a3d28a1")
}

// UnpackMarginExceedsFreeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error MarginExceedsFree(uint256 amount, uint256 free)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackMarginExceedsFreeError(raw []byte) (*SnapflowSupplierPayoutsMarginExceedsFree, error) {
	out := new(SnapflowSupplierPayoutsMarginExceedsFree)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "MarginExceedsFree", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNoPayoutChangePending represents a NoPayoutChangePending error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNoPayoutChangePending struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NoPayoutChangePending(address host)
func SnapflowSupplierPayoutsNoPayoutChangePendingErrorID() common.Hash {
	return common.HexToHash("0x9155f84e0ba8a8e7d9a8c4035f661ea5d03540e43961ca5160f78453f1a4c8fa")
}

// UnpackNoPayoutChangePendingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NoPayoutChangePending(address host)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNoPayoutChangePendingError(raw []byte) (*SnapflowSupplierPayoutsNoPayoutChangePending, error) {
	out := new(SnapflowSupplierPayoutsNoPayoutChangePending)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NoPayoutChangePending", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNoPostings represents a NoPostings error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNoPostings struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NoPostings()
func SnapflowSupplierPayoutsNoPostingsErrorID() common.Hash {
	return common.HexToHash("0x2004a0faf822be948bd7857bb549e3ea9b12a834bcb39f093d4ea741b2404b84")
}

// UnpackNoPostingsError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NoPostings()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNoPostingsError(raw []byte) (*SnapflowSupplierPayoutsNoPostings, error) {
	out := new(SnapflowSupplierPayoutsNoPostings)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NoPostings", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNotCurrentPayout represents a NotCurrentPayout error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNotCurrentPayout struct {
	Caller common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NotCurrentPayout(address caller)
func SnapflowSupplierPayoutsNotCurrentPayoutErrorID() common.Hash {
	return common.HexToHash("0xa485f77c610ffb061d6792a1dbf3adc3b28e65edc8ff9e679798937fe71f3a0e")
}

// UnpackNotCurrentPayoutError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NotCurrentPayout(address caller)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNotCurrentPayoutError(raw []byte) (*SnapflowSupplierPayoutsNotCurrentPayout, error) {
	out := new(SnapflowSupplierPayoutsNotCurrentPayout)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NotCurrentPayout", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNotTreasury represents a NotTreasury error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNotTreasury struct {
	Caller common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NotTreasury(address caller)
func SnapflowSupplierPayoutsNotTreasuryErrorID() common.Hash {
	return common.HexToHash("0x4eac61126a489da46bbac1910a4c6a36a7a65bd447cd9f3283b27687b2d5c059")
}

// UnpackNotTreasuryError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NotTreasury(address caller)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNotTreasuryError(raw []byte) (*SnapflowSupplierPayoutsNotTreasury, error) {
	out := new(SnapflowSupplierPayoutsNotTreasury)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NotTreasury", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNothingLocked represents a NothingLocked error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNothingLocked struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NothingLocked(address host)
func SnapflowSupplierPayoutsNothingLockedErrorID() common.Hash {
	return common.HexToHash("0xd9e7f38a93421ae8446a1af98ff381e9026174ec6cf0225b242c9efa9d2b9c89")
}

// UnpackNothingLockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NothingLocked(address host)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNothingLockedError(raw []byte) (*SnapflowSupplierPayoutsNothingLocked, error) {
	out := new(SnapflowSupplierPayoutsNothingLocked)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NothingLocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsNothingToWithdraw represents a NothingToWithdraw error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsNothingToWithdraw struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NothingToWithdraw(address host)
func SnapflowSupplierPayoutsNothingToWithdrawErrorID() common.Hash {
	return common.HexToHash("0xdc69dc16e4a8405b44139edda9a06ee66b303337358b6f4633533d65de15b7f4")
}

// UnpackNothingToWithdrawError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NothingToWithdraw(address host)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackNothingToWithdrawError(raw []byte) (*SnapflowSupplierPayoutsNothingToWithdraw, error) {
	out := new(SnapflowSupplierPayoutsNothingToWithdraw)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "NothingToWithdraw", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsPayoutNotPinned represents a PayoutNotPinned error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPayoutNotPinned struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutNotPinned(address host)
func SnapflowSupplierPayoutsPayoutNotPinnedErrorID() common.Hash {
	return common.HexToHash("0x73fb8976c1e9de168aa77cf02a8decacfcbc8ea66b62319ce562db027cfedb5e")
}

// UnpackPayoutNotPinnedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutNotPinned(address host)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutNotPinnedError(raw []byte) (*SnapflowSupplierPayoutsPayoutNotPinned, error) {
	out := new(SnapflowSupplierPayoutsPayoutNotPinned)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "PayoutNotPinned", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsPayoutUnchanged represents a PayoutUnchanged error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPayoutUnchanged struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutUnchanged(address host)
func SnapflowSupplierPayoutsPayoutUnchangedErrorID() common.Hash {
	return common.HexToHash("0x7bb6da48c02dcfdb2d55918f5ea090868ed907b937c23227c2c1469c3c012be2")
}

// UnpackPayoutUnchangedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutUnchanged(address host)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPayoutUnchangedError(raw []byte) (*SnapflowSupplierPayoutsPayoutUnchanged, error) {
	out := new(SnapflowSupplierPayoutsPayoutUnchanged)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "PayoutUnchanged", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsPosterHalted represents a PosterHalted error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPosterHalted struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PosterHalted()
func SnapflowSupplierPayoutsPosterHaltedErrorID() common.Hash {
	return common.HexToHash("0x317158f7b756b0cd3ee32a57742a98f8544e982373959f5c170ba84920de85c7")
}

// UnpackPosterHaltedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PosterHalted()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPosterHaltedError(raw []byte) (*SnapflowSupplierPayoutsPosterHalted, error) {
	out := new(SnapflowSupplierPayoutsPosterHalted)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "PosterHalted", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsPostingLimitExceeded represents a PostingLimitExceeded error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPostingLimitExceeded struct {
	Requested *big.Int
	Remaining *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PostingLimitExceeded(uint256 requested, uint256 remaining)
func SnapflowSupplierPayoutsPostingLimitExceededErrorID() common.Hash {
	return common.HexToHash("0x71f8e745f3122af9d5b803a241214d04a6aa034eb4be1ed4431579a2714c5a51")
}

// UnpackPostingLimitExceededError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PostingLimitExceeded(uint256 requested, uint256 remaining)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPostingLimitExceededError(raw []byte) (*SnapflowSupplierPayoutsPostingLimitExceeded, error) {
	out := new(SnapflowSupplierPayoutsPostingLimitExceeded)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "PostingLimitExceeded", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsPostingLimitNotLowered represents a PostingLimitNotLowered error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsPostingLimitNotLowered struct {
	Daily   *big.Int
	Current *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PostingLimitNotLowered(uint128 daily, uint128 current)
func SnapflowSupplierPayoutsPostingLimitNotLoweredErrorID() common.Hash {
	return common.HexToHash("0xbfc5a826d2ab24bf659baa4f88f53b6d71fd478b544feaee3e6fa2cb8a8c42ca")
}

// UnpackPostingLimitNotLoweredError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PostingLimitNotLowered(uint128 daily, uint128 current)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackPostingLimitNotLoweredError(raw []byte) (*SnapflowSupplierPayoutsPostingLimitNotLowered, error) {
	out := new(SnapflowSupplierPayoutsPostingLimitNotLowered)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "PostingLimitNotLowered", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsReentrancyGuardReentrantCall represents a ReentrancyGuardReentrantCall error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsReentrancyGuardReentrantCall struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ReentrancyGuardReentrantCall()
func SnapflowSupplierPayoutsReentrancyGuardReentrantCallErrorID() common.Hash {
	return common.HexToHash("0x3ee5aeb571de7fc460830b4d0017439a1ca56fb0bc39062227ade4fe4a24c1ca")
}

// UnpackReentrancyGuardReentrantCallError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ReentrancyGuardReentrantCall()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackReentrancyGuardReentrantCallError(raw []byte) (*SnapflowSupplierPayoutsReentrancyGuardReentrantCall, error) {
	out := new(SnapflowSupplierPayoutsReentrancyGuardReentrantCall)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "ReentrancyGuardReentrantCall", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsRelayFeeTooHigh represents a RelayFeeTooHigh error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsRelayFeeTooHigh struct {
	RelayFee    *big.Int
	MaxRelayFee *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee)
func SnapflowSupplierPayoutsRelayFeeTooHighErrorID() common.Hash {
	return common.HexToHash("0x06442d3f16b83b0ecc20bf5f761e8335ca7b4b2d2998f385252680b2d26f07ef")
}

// UnpackRelayFeeTooHighError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackRelayFeeTooHighError(raw []byte) (*SnapflowSupplierPayoutsRelayFeeTooHigh, error) {
	out := new(SnapflowSupplierPayoutsRelayFeeTooHigh)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "RelayFeeTooHigh", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsSafeCastOverflowedUintDowncast represents a SafeCastOverflowedUintDowncast error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsSafeCastOverflowedUintDowncast struct {
	Bits  uint8
	Value *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SafeCastOverflowedUintDowncast(uint8 bits, uint256 value)
func SnapflowSupplierPayoutsSafeCastOverflowedUintDowncastErrorID() common.Hash {
	return common.HexToHash("0x6dfcc6503a32754ce7a89698e18201fc5294fd4aad43edefee786f88423b1a12")
}

// UnpackSafeCastOverflowedUintDowncastError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SafeCastOverflowedUintDowncast(uint8 bits, uint256 value)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackSafeCastOverflowedUintDowncastError(raw []byte) (*SnapflowSupplierPayoutsSafeCastOverflowedUintDowncast, error) {
	out := new(SnapflowSupplierPayoutsSafeCastOverflowedUintDowncast)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "SafeCastOverflowedUintDowncast", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsSafeERC20FailedOperation represents a SafeERC20FailedOperation error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsSafeERC20FailedOperation struct {
	Token common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SafeERC20FailedOperation(address token)
func SnapflowSupplierPayoutsSafeERC20FailedOperationErrorID() common.Hash {
	return common.HexToHash("0x5274afe73c98b4749fc91ffae6b7b574e7842cb2144a159e9377a5f20b32edf9")
}

// UnpackSafeERC20FailedOperationError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SafeERC20FailedOperation(address token)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackSafeERC20FailedOperationError(raw []byte) (*SnapflowSupplierPayoutsSafeERC20FailedOperation, error) {
	out := new(SnapflowSupplierPayoutsSafeERC20FailedOperation)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "SafeERC20FailedOperation", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsStringTooLong represents a StringTooLong error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsStringTooLong struct {
	Str string
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error StringTooLong(string str)
func SnapflowSupplierPayoutsStringTooLongErrorID() common.Hash {
	return common.HexToHash("0x305a27a93f8e33b7392df0a0f91d6fc63847395853c45991eec52dbf24d72381")
}

// UnpackStringTooLongError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error StringTooLong(string str)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackStringTooLongError(raw []byte) (*SnapflowSupplierPayoutsStringTooLong, error) {
	out := new(SnapflowSupplierPayoutsStringTooLong)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "StringTooLong", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsTooManyPostings represents a TooManyPostings error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsTooManyPostings struct {
	Count    *big.Int
	MaxCount *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error TooManyPostings(uint256 count, uint256 maxCount)
func SnapflowSupplierPayoutsTooManyPostingsErrorID() common.Hash {
	return common.HexToHash("0xd540a447e45490f0cd0b6eb51bc4b698be66bd5de62f1e3ecb94570c7e5fbc2c")
}

// UnpackTooManyPostingsError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error TooManyPostings(uint256 count, uint256 maxCount)
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackTooManyPostingsError(raw []byte) (*SnapflowSupplierPayoutsTooManyPostings, error) {
	out := new(SnapflowSupplierPayoutsTooManyPostings)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "TooManyPostings", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsZeroAddress represents a ZeroAddress error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsZeroAddress struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ZeroAddress()
func SnapflowSupplierPayoutsZeroAddressErrorID() common.Hash {
	return common.HexToHash("0xd92e233df2717d4a40030e20904abd27b68fcbeede117eaaccbbdac9618c8c73")
}

// UnpackZeroAddressError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ZeroAddress()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackZeroAddressError(raw []byte) (*SnapflowSupplierPayoutsZeroAddress, error) {
	out := new(SnapflowSupplierPayoutsZeroAddress)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "ZeroAddress", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowSupplierPayoutsZeroAmount represents a ZeroAmount error raised by the SnapflowSupplierPayouts contract.
type SnapflowSupplierPayoutsZeroAmount struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ZeroAmount()
func SnapflowSupplierPayoutsZeroAmountErrorID() common.Hash {
	return common.HexToHash("0x1f2a2005cb66a8e145327e8814e243a0996aec9bfe1e15a495778b1236dbd485")
}

// UnpackZeroAmountError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ZeroAmount()
func (snapflowSupplierPayouts *SnapflowSupplierPayouts) UnpackZeroAmountError(raw []byte) (*SnapflowSupplierPayoutsZeroAmount, error) {
	out := new(SnapflowSupplierPayoutsZeroAmount)
	if err := snapflowSupplierPayouts.abi.UnpackIntoInterface(out, "ZeroAmount", raw); err != nil {
		return nil, err
	}
	return out, nil
}
