; ERC20 Token in EVMLisp
; A minimal ERC20 implementation

(contract ERC20
  ; Storage slots:
  ; 0: total supply
  ; keccak256(address, 1): balances mapping
  ; keccak256(owner, keccak256(spender, 2)): allowances mapping

  ; name() -> string
  (external "name()"
    []
    (mstore 0 0x20)
    (mstore 0x20 8)
    (mstore 0x40 "EVMLisp")
    (return 0 0x60))

  ; symbol() -> string  
  (external "symbol()"
    []
    (mstore 0 0x20)
    (mstore 0x20 4)
    (mstore 0x40 "LISP")
    (return 0 0x60))

  ; decimals() -> uint8
  (external "decimals()"
    []
    (mstore 0 18)
    (return 0 32))

  ; totalSupply() -> uint256
  (external "totalSupply()"
    []
    (mstore 0 (sload 0))
    (return 0 32))

  ; balanceOf(address) -> uint256
  (external "balanceOf(address)"
    [account]
    (mstore 0 account)
    (mstore 0x20 1)
    (let [slot (keccak256 0 0x40)]
      (mstore 0 (sload slot))
      (return 0 32)))

  ; transfer(address,uint256) -> bool
  (external "transfer(address,uint256)"
    [to amount]
    (let [from (caller)]
      ; Get sender balance slot
      (mstore 0 from)
      (mstore 0x20 1)
      (let [from-slot (keccak256 0 0x40)
            from-bal (sload from-slot)]
        ; Check balance
        (require (>= from-bal amount))
        
        ; Deduct from sender
        (sstore from-slot (- from-bal amount))
        
        ; Get recipient balance slot
        (mstore 0 to)
        (mstore 0x20 1)
        (let [to-slot (keccak256 0 0x40)
              to-bal (sload to-slot)]
          ; Add to recipient
          (sstore to-slot (+ to-bal amount))
          
          ; Return true
          (mstore 0 1)
          (return 0 32)))))

  ; approve(address,uint256) -> bool
  (external "approve(address,uint256)"
    [spender amount]
    (let [owner (caller)]
      ; Get allowance slot: keccak256(owner, keccak256(spender, 2))
      (mstore 0 spender)
      (mstore 0x20 2)
      (let [inner-hash (keccak256 0 0x40)]
        (mstore 0 owner)
        (mstore 0x20 inner-hash)
        (let [slot (keccak256 0 0x40)]
          (sstore slot amount)
          (mstore 0 1)
          (return 0 32)))))

  ; allowance(address,address) -> uint256
  (external "allowance(address,address)"
    [owner spender]
    (mstore 0 spender)
    (mstore 0x20 2)
    (let [inner-hash (keccak256 0 0x40)]
      (mstore 0 owner)
      (mstore 0x20 inner-hash)
      (let [slot (keccak256 0 0x40)]
        (mstore 0 (sload slot))
        (return 0 32))))

  ; transferFrom(address,address,uint256) -> bool
  (external "transferFrom(address,address,uint256)"
    [from to amount]
    ; Check allowance
    (let [spender (caller)]
      (mstore 0 spender)
      (mstore 0x20 2)
      (let [inner-hash (keccak256 0 0x40)]
        (mstore 0 from)
        (mstore 0x20 inner-hash)
        (let [allowance-slot (keccak256 0 0x40)
              current-allowance (sload allowance-slot)]
          (require (>= current-allowance amount))
          
          ; Reduce allowance
          (sstore allowance-slot (- current-allowance amount))
          
          ; Get sender balance
          (mstore 0 from)
          (mstore 0x20 1)
          (let [from-slot (keccak256 0 0x40)
                from-bal (sload from-slot)]
            (require (>= from-bal amount))
            
            ; Deduct from sender
            (sstore from-slot (- from-bal amount))
            
            ; Get recipient balance
            (mstore 0 to)
            (mstore 0x20 1)
            (let [to-slot (keccak256 0 0x40)
                  to-bal (sload to-slot)]
              ; Add to recipient
              (sstore to-slot (+ to-bal amount))
              
              ; Return true
              (mstore 0 1)
              (return 0 32)))))))

  ; mint(address,uint256)
  ; Only for demo - no access control
  (external "mint(address,uint256)"
    [to amount]
    ; Increase total supply
    (let [supply (sload 0)]
      (sstore 0 (+ supply amount)))
    
    ; Add to recipient balance
    (mstore 0 to)
    (mstore 0x20 1)
    (let [slot (keccak256 0 0x40)
          bal (sload slot)]
      (sstore slot (+ bal amount))
      (stop))))
