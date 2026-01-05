# EVMLisp

A Lisp-like programming language that compiles to EVM bytecode.

## Installation

```bash
npm install
npm link  # to use globally
```

## Usage

```bash
# Compile a contract
evmlisp examples/counter.lisp

# With deployment bytecode
evmlisp -d examples/counter.lisp

# Output to file
evmlisp -d -o counter.bin examples/counter.lisp
```

## Language Reference

### Basic Syntax

```lisp
; Comments start with semicolon

; Numbers
42
0x2a

; Arithmetic
(+ 1 2)      ; => 3
(- 10 5)     ; => 5
(* 3 4)      ; => 12
(/ 20 4)     ; => 5
(mod 17 5)   ; => 2
(exp 2 8)    ; => 256

; Comparisons
(< a b)
(> a b)
(= a b)
(eq a b)
(lt a b)
(gt a b)

; Bitwise
(and a b)
(or a b)
(xor a b)
(not a)
(shl shift value)
(shr shift value)
```

### Control Flow

```lisp
; If expression (returns a value)
(if condition
  then-expr
  else-expr)

; When (no else branch)
(when condition
  expr1
  expr2)

; Cond (multiple conditions)
(cond
  (condition1 result1)
  (condition2 result2)
  (else default))

; Do (sequence of expressions)
(do
  expr1
  expr2
  expr3)  ; returns last value
```

### Variables

```lisp
; Let bindings (stack-based locals)
(let [x 10
      y 20]
  (+ x y))

; Storage variables
(def counter 0)           ; define with initial value
(storage counter)         ; read
(storage counter 42)      ; write
```

### EVM Primitives

```lisp
; Environment
(caller)          ; msg.sender
(callvalue)       ; msg.value
(address)         ; contract address
(origin)          ; tx.origin
(gasprice)        ; tx.gasprice
(gas)             ; remaining gas
(coinbase)        ; block.coinbase
(timestamp)       ; block.timestamp
(number)          ; block.number
(chainid)         ; chain ID
(selfbalance)     ; contract balance
(balance addr)    ; balance of address

; Calldata
(calldatasize)
(calldataload offset)
(calldatacopy destOffset offset size)

; Memory
(mload offset)
(mstore offset value)
(mstore8 offset value)

; Storage
(sload slot)
(sstore slot value)

; Transient storage (EIP-1153)
(tload slot)
(tstore slot value)

; Control
(return offset size)
(revert offset size)
(stop)
(invalid)

; Calls
(call gas addr value inOff inSize outOff outSize)
(staticcall gas addr inOff inSize outOff outSize)
(delegatecall gas addr inOff inSize outOff outSize)

; Create
(create value offset size)
(create2 value offset size salt)

; Logs
(log0 offset size)
(log1 offset size topic1)
(log2 offset size topic1 topic2)
(log3 offset size topic1 topic2 topic3)
(log4 offset size topic1 topic2 topic3 topic4)

; Hashing
(keccak256 offset size)
```

### Contracts

```lisp
(contract MyContract
  ; External function with selector matching
  (external "functionName(uint256,address)"
    [param1 param2]
    ; function body
    (mstore 0 result)
    (return 0 32))
  
  ; Another function
  (external "anotherFunction()"
    []
    (stop)))
```

### Helpers

```lisp
; Require (reverts if false)
(require condition)

; Function selector
(selector "transfer(address,uint256)")

; ABI decoding
(abi-decode 4)  ; decode first param at offset 4

; Raw assembly
(asm push1 0x60 mload)
```

## Examples

### Counter Contract

```lisp
(contract Counter
  (external "get()"
    []
    (mstore 0 (sload 0))
    (return 0 32))

  (external "increment()"
    []
    (sstore 0 (+ (sload 0) 1))
    (stop))

  (external "set(uint256)"
    [value]
    (sstore 0 value)
    (stop)))
```

### Simple Vault

```lisp
(contract Vault
  (external "deposit()"
    []
    (let [sender (caller)
          amount (callvalue)]
      (require (> amount 0))
      (mstore 0 sender)
      (mstore 0x20 0)
      (let [slot (keccak256 0 0x40)
            current (sload slot)]
        (sstore slot (+ current amount))
        (stop))))

  (external "withdraw(uint256)"
    [amount]
    (let [sender (caller)]
      (mstore 0 sender)
      (mstore 0x20 0)
      (let [slot (keccak256 0 0x40)
            balance (sload slot)]
        (require (>= balance amount))
        (sstore slot (- balance amount))
        (let [success (call (gas) sender amount 0 0 0 0)]
          (require success)
          (stop))))))
```

## API Usage

```javascript
const { compile, compileToHex } = require('evmlisp')

const source = '(+ 1 2)'
const bytecode = compileToHex(source)
// => '0x6001600201'

// With deployment bytecode
const deployable = compileToHex(source, { deploy: true })
```

## Testing

```bash
npm test
```

## License

MIT
