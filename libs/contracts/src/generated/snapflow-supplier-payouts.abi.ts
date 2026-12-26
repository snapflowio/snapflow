//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// SnapflowSupplierPayouts
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowSupplierPayoutsAbi = [
  {
    type: 'constructor',
    inputs: [
      { name: 'token_', internalType: 'contract IERC20', type: 'address' },
      {
        name: 'roles',
        internalType: 'struct PayoutsRoles',
        type: 'tuple',
        components: [
          { name: 'admin', internalType: 'address', type: 'address' },
          { name: 'treasury', internalType: 'address', type: 'address' },
          { name: 'poster', internalType: 'address', type: 'address' },
          { name: 'guardian', internalType: 'address', type: 'address' },
        ],
      },
      {
        name: 'windows',
        internalType: 'struct PayoutsWindows',
        type: 'tuple',
        components: [
          { name: 'releaseDelay', internalType: 'uint64', type: 'uint64' },
          { name: 'payoutChangeDelay', internalType: 'uint64', type: 'uint64' },
        ],
      },
      { name: 'dailyPostingLimit', internalType: 'uint128', type: 'uint128' },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'DEFAULT_ADMIN_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'GUARDIAN_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'POSTER_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'cancelPayoutChange',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'domainSeparator',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'eip712Domain',
    outputs: [
      { name: 'fields', internalType: 'bytes1', type: 'bytes1' },
      { name: 'name', internalType: 'string', type: 'string' },
      { name: 'version', internalType: 'string', type: 'string' },
      { name: 'chainId', internalType: 'uint256', type: 'uint256' },
      { name: 'verifyingContract', internalType: 'address', type: 'address' },
      { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
      { name: 'extensions', internalType: 'uint256[]', type: 'uint256[]' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'freeMargin',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'role', internalType: 'bytes32', type: 'bytes32' }],
    name: 'getRoleAdmin',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'grantRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'hasRole',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'hosts', internalType: 'address[]', type: 'address[]' }],
    name: 'hostEarningsMany',
    outputs: [
      {
        name: 'summaries',
        internalType: 'struct HostEarningsSummary[]',
        type: 'tuple[]',
        components: [
          { name: 'locked', internalType: 'uint128', type: 'uint128' },
          { name: 'available', internalType: 'uint128', type: 'uint128' },
          { name: 'nextUnlockAt', internalType: 'uint64', type: 'uint64' },
          { name: 'postedTotal', internalType: 'uint256', type: 'uint256' },
          { name: 'withdrawnTotal', internalType: 'uint256', type: 'uint256' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'hostEarningsOf',
    outputs: [
      {
        name: '',
        internalType: 'struct HostEarningsSummary',
        type: 'tuple',
        components: [
          { name: 'locked', internalType: 'uint128', type: 'uint128' },
          { name: 'available', internalType: 'uint128', type: 'uint128' },
          { name: 'nextUnlockAt', internalType: 'uint64', type: 'uint64' },
          { name: 'postedTotal', internalType: 'uint256', type: 'uint256' },
          { name: 'withdrawnTotal', internalType: 'uint256', type: 'uint256' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'daily', internalType: 'uint128', type: 'uint128' }],
    name: 'lowerPostingLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'nonces',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'outstanding',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'payoutChangeDelay',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'payoutOf',
    outputs: [
      {
        name: '',
        internalType: 'struct PayoutPin',
        type: 'tuple',
        components: [
          { name: 'current', internalType: 'address', type: 'address' },
          { name: 'effectiveAt', internalType: 'uint64', type: 'uint64' },
          { name: 'pending', internalType: 'address', type: 'address' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'postings',
        internalType: 'struct Posting[]',
        type: 'tuple[]',
        components: [
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'amount', internalType: 'uint128', type: 'uint128' },
        ],
      },
      { name: 'collectionRef', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'postEarnings',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'collectionRef', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'posted',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'postingLimit',
    outputs: [
      {
        name: '',
        internalType: 'struct PostingLimit',
        type: 'tuple',
        components: [
          { name: 'daily', internalType: 'uint128', type: 'uint128' },
          { name: 'used', internalType: 'uint128', type: 'uint128' },
          { name: 'epoch', internalType: 'uint64', type: 'uint64' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'host', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint128', type: 'uint128' },
      { name: 'reason', internalType: 'enum ReductionReason', type: 'uint8' },
      { name: 'ref', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'reduceLocked',
    outputs: [{ name: 'reduced', internalType: 'uint128', type: 'uint128' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'releaseDelay',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'renounceRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'revokeRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'change',
        internalType: 'struct PayoutAddress',
        type: 'tuple',
        components: [
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'payout', internalType: 'address', type: 'address' },
          { name: 'nonce', internalType: 'uint256', type: 'uint256' },
          { name: 'deadline', internalType: 'uint256', type: 'uint256' },
        ],
      },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'setPayoutAddressWithSig',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'daily', internalType: 'uint128', type: 'uint128' }],
    name: 'setPostingLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'treasury_', internalType: 'address', type: 'address' }],
    name: 'setTreasury',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'interfaceId', internalType: 'bytes4', type: 'bytes4' }],
    name: 'supportsInterface',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'token',
    outputs: [{ name: '', internalType: 'contract IERC20', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'treasury',
    outputs: [{ name: '', internalType: 'address', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'withdrawHost',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'withdrawal',
        internalType: 'struct HostWithdrawal',
        type: 'tuple',
        components: [
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'relayer', internalType: 'address', type: 'address' },
          { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
          { name: 'nonce', internalType: 'uint256', type: 'uint256' },
          { name: 'deadline', internalType: 'uint256', type: 'uint256' },
        ],
      },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'withdrawHostWithSig',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'amount', internalType: 'uint256', type: 'uint256' }],
    name: 'withdrawMargin',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  { type: 'event', anonymous: false, inputs: [], name: 'EIP712DomainChanged' },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'collectionRef',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'count',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'total',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'EarningsPosted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'reason',
        internalType: 'enum ReductionReason',
        type: 'uint8',
        indexed: false,
      },
      { name: 'ref', internalType: 'bytes32', type: 'bytes32', indexed: true },
    ],
    name: 'EarningsReduced',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'payout',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'HostWithdrawn',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'outstanding',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'MarginWithdrawn',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'payout',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'PayoutAddressSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'pending',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'PayoutChangeCancelled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'current',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'pending',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'effectiveAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'PayoutChangeScheduled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'by', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'daily',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'PostingLimitSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'unlockAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
      {
        name: 'collectionRef',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
    ],
    name: 'PostingRecorded',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      { name: 'fee', internalType: 'uint256', type: 'uint256', indexed: false },
    ],
    name: 'RelayFeePaid',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'previousAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'newAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
    ],
    name: 'RoleAdminChanged',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleGranted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleRevoked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'previous',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'treasury',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'TreasurySet',
  },
  { type: 'error', inputs: [], name: 'AccessControlBadConfirmation' },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'neededRole', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'AccessControlUnauthorizedAccount',
  },
  { type: 'error', inputs: [], name: 'AdminRoleLocked' },
  {
    type: 'error',
    inputs: [
      { name: 'collectionRef', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'CollectionAlreadyPosted',
  },
  {
    type: 'error',
    inputs: [{ name: 'deadline', internalType: 'uint256', type: 'uint256' }],
    name: 'ExpiredSignature',
  },
  {
    type: 'error',
    inputs: [
      { name: 'available', internalType: 'uint256', type: 'uint256' },
      { name: 'requested', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'InsufficientCollected',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'nonce', internalType: 'uint256', type: 'uint256' },
      { name: 'expectedNonce', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'InvalidNonce',
  },
  {
    type: 'error',
    inputs: [{ name: 'payout', internalType: 'address', type: 'address' }],
    name: 'InvalidPayout',
  },
  { type: 'error', inputs: [], name: 'InvalidRoles' },
  { type: 'error', inputs: [], name: 'InvalidShortString' },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSignature',
  },
  {
    type: 'error',
    inputs: [{ name: 'treasury', internalType: 'address', type: 'address' }],
    name: 'InvalidTreasury',
  },
  {
    type: 'error',
    inputs: [{ name: 'window', internalType: 'uint64', type: 'uint64' }],
    name: 'InvalidWindow',
  },
  {
    type: 'error',
    inputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'free', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'MarginExceedsFree',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'NoPayoutChangePending',
  },
  { type: 'error', inputs: [], name: 'NoPostings' },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotCurrentPayout',
  },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotTreasury',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'NothingLocked',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'NothingToWithdraw',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'PayoutNotPinned',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'PayoutUnchanged',
  },
  { type: 'error', inputs: [], name: 'PosterHalted' },
  {
    type: 'error',
    inputs: [
      { name: 'requested', internalType: 'uint256', type: 'uint256' },
      { name: 'remaining', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'PostingLimitExceeded',
  },
  {
    type: 'error',
    inputs: [
      { name: 'daily', internalType: 'uint128', type: 'uint128' },
      { name: 'current', internalType: 'uint128', type: 'uint128' },
    ],
    name: 'PostingLimitNotLowered',
  },
  { type: 'error', inputs: [], name: 'ReentrancyGuardReentrantCall' },
  {
    type: 'error',
    inputs: [
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'maxRelayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'RelayFeeTooHigh',
  },
  {
    type: 'error',
    inputs: [
      { name: 'bits', internalType: 'uint8', type: 'uint8' },
      { name: 'value', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'SafeCastOverflowedUintDowncast',
  },
  {
    type: 'error',
    inputs: [{ name: 'token', internalType: 'address', type: 'address' }],
    name: 'SafeERC20FailedOperation',
  },
  {
    type: 'error',
    inputs: [{ name: 'str', internalType: 'string', type: 'string' }],
    name: 'StringTooLong',
  },
  {
    type: 'error',
    inputs: [
      { name: 'count', internalType: 'uint256', type: 'uint256' },
      { name: 'maxCount', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'TooManyPostings',
  },
  { type: 'error', inputs: [], name: 'ZeroAddress' },
  { type: 'error', inputs: [], name: 'ZeroAmount' },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// snapflowSupplierPayouts runtime code
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowSupplierPayoutsRuntimeCode = {
  hash: '0x79ca0877a5a17493761d3010b4709c417df60e39529cdc832515d64b95a4af20',
  immutableRanges: [
    {
      start: 413,
      length: 32,
    },
    {
      start: 1406,
      length: 32,
    },
    {
      start: 1510,
      length: 32,
    },
    {
      start: 1890,
      length: 32,
    },
    {
      start: 2025,
      length: 32,
    },
    {
      start: 2067,
      length: 32,
    },
    {
      start: 2340,
      length: 32,
    },
    {
      start: 2696,
      length: 32,
    },
    {
      start: 3828,
      length: 32,
    },
    {
      start: 5514,
      length: 32,
    },
    {
      start: 5837,
      length: 32,
    },
    {
      start: 6898,
      length: 32,
    },
    {
      start: 7384,
      length: 32,
    },
    {
      start: 9486,
      length: 32,
    },
    {
      start: 9540,
      length: 32,
    },
    {
      start: 9619,
      length: 32,
    },
    {
      start: 9657,
      length: 32,
    },
    {
      start: 9729,
      length: 32,
    },
  ],
} as const
