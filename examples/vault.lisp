; Simple ETH Vault in EVMLisp
; Allows deposits and withdrawals with owner control

(contract Vault
  ; Storage:
  ; 0: owner address
  ; 1: total deposits
  ; keccak256(address, 2): user balances

  ; Constructor would set owner to msg.sender
  ; For now, first depositor becomes owner if unset

  ; deposit()
  ; Deposit ETH to the vault
  (external "deposit()"
    []
    (let [sender (caller)
          amount (callvalue)]
      ; Require non-zero deposit
      (require (> amount 0))
      
      ; Set owner if not set
      (when (= (sload 0) 0)
        (sstore 0 sender))
      
      ; Get user balance slot
      (mstore 0 sender)
      (mstore 0x20 2)
      (let [slot (keccak256 0 0x40)
            current (sload slot)]
        ; Update user balance
        (sstore slot (+ current amount))
        
        ; Update total deposits
        (sstore 1 (+ (sload 1) amount))
        
        (stop))))

  ; withdraw(uint256)
  ; Withdraw ETH from the vault
  (external "withdraw(uint256)"
    [amount]
    (let [sender (caller)]
      ; Get user balance
      (mstore 0 sender)
      (mstore 0x20 2)
      (let [slot (keccak256 0 0x40)
            balance (sload slot)]
        ; Check sufficient balance
        (require (>= balance amount))
        
        ; Update balance
        (sstore slot (- balance amount))
        (sstore 1 (- (sload 1) amount))
        
        ; Transfer ETH
        ; call(gas, to, value, inOffset, inSize, outOffset, outSize)
        (let [success (call (gas) sender amount 0 0 0 0)]
          (require success)
          (stop)))))

  ; getBalance(address) -> uint256
  (external "getBalance(address)"
    [account]
    (mstore 0 account)
    (mstore 0x20 2)
    (let [slot (keccak256 0 0x40)]
      (mstore 0 (sload slot))
      (return 0 32)))

  ; getTotalDeposits() -> uint256
  (external "getTotalDeposits()"
    []
    (mstore 0 (sload 1))
    (return 0 32))

  ; getOwner() -> address
  (external "getOwner()"
    []
    (mstore 0 (sload 0))
    (return 0 32))

  ; withdrawAll()
  ; Owner can withdraw all funds (emergency)
  (external "withdrawAll()"
    []
    (require (= (caller) (sload 0)))
    (let [balance (selfbalance)]
      (let [success (call (gas) (caller) balance 0 0 0 0)]
        (require success)
        (sstore 1 0)
        (stop)))))
