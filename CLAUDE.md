# EVMLisp Project Documentation

## Project Overview

EVMLisp is a Lisp-like programming language that compiles to Ethereum Virtual Machine (EVM) bytecode. It provides a functional programming alternative to Solidity for writing smart contracts, featuring:

- Complete Lisp-to-EVM compiler toolchain (lexer → parser → compiler)
- Support for all major EVM opcodes and operations
- High-level abstractions for contracts, functions, and control flow
- Command-line interface for compiling .lisp files to deployable bytecode
- Minimal dependencies (only js-sha3 for Keccak-256 hashing)

**Language**: JavaScript (Node.js), ~1,720 lines of code

## Architecture

### Compilation Pipeline

```
Source Code (.lisp) → Lexer → Tokens → Parser → AST → Compiler → EVM Bytecode
```

### Core Components

#### 1. Lexer (`src/lexer.js` - 178 lines)
- Tokenizes source code into primitive elements
- Token types: LPAREN, RPAREN, LBRACKET, RBRACKET, NUMBER, HEX, STRING, SYMBOL, KEYWORD, EOF
- Handles numbers (decimal/hex), strings (with escapes), keywords (`:keyword`), comments (`;`)

#### 2. Parser (`src/parser.js` - 130 lines)
- Converts token stream into Abstract Syntax Tree (AST)
- Node types: NUMBER, HEX, STRING, SYMBOL, KEYWORD, LIST, VECTOR
- Recursive descent parsing for nested structures

#### 3. Compiler (`src/compiler.js` - 693 lines)
**Most complex component** - handles bytecode generation

**CompilerContext class**:
- Manages bytecode emission and label resolution
- Tracks variable bindings (stack-based with DUP instructions)
- Allocates storage slots for def variables
- Handles function definitions and dispatch
- Maintains stack depth tracking

**Compiler class**:
- Implements ~40 built-in functions/operations
- Categories: arithmetic, comparisons, bitwise, control flow, variables, EVM primitives, memory/storage, calls, logs, contract structure

#### 4. Opcodes (`src/opcodes.js` - 177 lines)
- Complete EVM opcode definitions (0x00 to 0xff)
- Helper functions: `pushN()`, `dupN()`, `swapN()`
- Supports latest EVM features (PUSH0, TLOAD/TSTORE)

#### 5. CLI (`bin/evmlisp.js` - 60 lines)
- Command-line interface with `-d/--deploy` and `-o/--output` flags

#### 6. API (`src/index.js` - 32 lines)
- Exports: `compile()`, `compileToHex()`, and compiler classes

## Development Setup

### Installation
```bash
npm install          # Install dependencies (js-sha3)
npm link            # Make 'evmlisp' globally available
```

### Running Tests
```bash
npm test            # Runs test/test.js (19 tests total)
```

### Usage
```bash
# Compile to bytecode (hex output)
evmlisp examples/counter.lisp

# Generate deployment bytecode
evmlisp -d examples/counter.lisp

# Output to file
evmlisp -d -o contract.bin examples/counter.lisp
```

### API Usage
```javascript
const { compileToHex } = require('./src/index.js')
const bytecode = compileToHex('(+ 1 2)', { deploy: true })
```

## Language Reference

### Syntax Basics
- **S-expressions**: All code is in list form: `(function arg1 arg2 ...)`
- **Comments**: Semicolon-prefixed: `; this is a comment`
- **Numbers**: `42` (decimal) or `0x2a` (hex)
- **Strings**: `"hello world"` with standard escape sequences
- **Keywords**: `:keyword` syntax for special identifiers

### Variable Types

#### Stack Variables (let)
```lisp
(let [x 10 y 20]
  (+ x y))  ; Returns 30
```
- Temporary local bindings
- Stack-based (accessed via DUP instructions)
- Scope-limited to let body

#### Storage Variables (def)
```lisp
(def counter 0)  ; Allocates storage slot

(external "increment()"
  []
  (storage counter (+ (storage counter) 1)))
```
- Persistent contract state
- Allocated sequential storage slots (0, 1, 2, ...)
- Access/modify with `(storage var)` or `(storage var value)`

### Control Flow

#### if/when
```lisp
(if condition then-expr else-expr)
(when condition body...)  ; No else branch
```

#### cond (multi-branch)
```lisp
(cond
  ((< x 0) "negative")
  ((= x 0) "zero")
  ((> x 0) "positive"))
```

#### do (sequential)
```lisp
(do
  (expr1)
  (expr2)
  (expr3))  ; Returns result of expr3
```

### Contract Structure

```lisp
(contract ContractName
  (def state-var 0)

  (external "functionName(uint256,address)"
    [param1 param2]
    (do
      ; function body
      (require (> param1 0) "Must be positive")
      (storage state-var param1)
      param1)))  ; Return value
```

**Key points**:
- `external` defines public functions
- First arg is function signature string (for ABI selector computation)
- Second arg is parameter vector `[param1 param2]`
- Body is executed and last expression is returned
- Function selectors computed via Keccak-256 hash (first 4 bytes)

### Built-in Functions

#### Arithmetic
`+`, `-`, `*`, `/`, `mod`, `exp`, `addmod`, `mulmod`

#### Comparisons
`<`, `>`, `=`, `eq`, `lt`, `gt`, `slt`, `sgt`

#### Bitwise
`and`, `or`, `xor`, `not`, `shl`, `shr`, `sar`, `byte`, `signextend`

#### EVM Context
`caller`, `callvalue`, `address`, `origin`, `gasprice`, `gas`, `gaslimit`, `timestamp`, `number`, `difficulty`, `basefee`, `chainid`, `selfbalance`, `balance`, `codesize`, `extcodesize`, `blockhash`, `coinbase`

#### Memory/Storage
`mload`, `mstore`, `mstore8`, `sload`, `sstore`, `tload`, `tstore` (transient storage)

#### Contract Calls
`call`, `staticcall`, `delegatecall`, `create`, `create2`

#### Logs/Events
`log0`, `log1`, `log2`, `log3`, `log4`

#### Helpers
- `require`: `(require condition error-message)` - reverts if false
- `selector`: `(selector "functionSig()")` - returns 4-byte selector
- `abi-decode`: Extract parameter from calldata
- `abi-encode`: Encode return values
- `asm`: Inline raw bytecode

## Important Patterns

### Storage Mapping Pattern
For dynamic mappings (like ERC20 balances), use Keccak-256:

```lisp
(def balances-slot 0)

; Get balance[address]
(let [slot (sha3 address balances-slot)]
  (sload slot))

; Set balance[address] = amount
(let [slot (sha3 address balances-slot)]
  (sstore slot amount))
```

### Function Dispatch
The compiler automatically generates dispatch logic:
1. Reads 4-byte selector from calldata
2. Compares with each function's selector
3. Jumps to matching function or reverts

### ABI Encoding/Decoding
```lisp
; Decode first parameter (offset 4, skip selector)
(abi-decode 4)

; Encode return value
(abi-encode value)
```

### ETH Transfers
```lisp
; Send ETH using call
(let [success (call gas recipient value 0 0 0 0)]
  (require success "Transfer failed"))
```

## Examples

### Counter Contract (`examples/counter.lisp`)
Simple state management with get/increment/decrement/set functions.

### ERC20 Token (`examples/erc20.lisp`)
Full ERC20 implementation demonstrating:
- Storage mappings for balances and allowances
- Transfer logic with require statements
- Nested let bindings for slot computation

### Vault Contract (`examples/vault.lisp`)
ETH deposit/withdrawal system with owner management.

## Development Workflow

### Adding New Built-in Functions
1. Add opcode to `src/opcodes.js` if needed
2. Implement compilation logic in `src/compiler.js` `Compiler` class
3. Handle in `compileExpr()` switch statement
4. Add test case to `test/test.js`

### Modifying Language Syntax
1. Update lexer tokenization if new token types needed
2. Adjust parser AST generation
3. Update compiler to handle new AST nodes
4. Document in README.md

### Testing Strategy
- Unit tests for lexer (tokenization)
- Unit tests for parser (AST generation)
- Unit tests for compiler (bytecode correctness)
- Integration tests (full contract compilation)

## Key Technical Details

### Stack Management
- Compiler tracks stack depth during compilation
- Variables accessed via `DUP` instructions (e.g., `DUP1` for top of stack)
- Automatic cleanup with `SWAP` and `POP` after expression evaluation

### Label Resolution (Two-Pass)
1. First pass: emit placeholder bytes for jump destinations
2. Second pass: resolve actual addresses and patch bytecode
3. Enables forward references (jump before label definition)

### BigInt Usage
- All numbers handled as BigInt to support EVM's 256-bit arithmetic
- Critical for correctness when dealing with large values

### Deployment Bytecode
When `-d` flag is used:
1. Wraps runtime bytecode with constructor logic
2. Uses `CODECOPY` to copy runtime code to memory
3. Returns runtime code for contract creation on-chain

### Function Selectors
- Computed as `keccak256("functionName(type1,type2)")[:4]`
- Uses js-sha3 library for Keccak-256 (not standard SHA-3)
- Matches Ethereum's ABI specification

## Common Tasks

### Compile and Check Bytecode
```bash
evmlisp examples/counter.lisp | tee output.hex
```

### Debug Compilation
Add console.log statements in `src/compiler.js` to trace:
- AST nodes being processed
- Bytecode being emitted
- Stack depth changes
- Label resolutions

### Verify Opcode Output
Check `opcodes.js` mapping against [evm.codes](https://www.evm.codes/) for accuracy.

## Testing Checklist

When making changes:
- [ ] Run `npm test` (all tests must pass)
- [ ] Compile all example contracts successfully
- [ ] Verify bytecode output is valid hex
- [ ] Check that deployment bytecode works (with `-d`)
- [ ] Test edge cases (empty contracts, deep nesting, large numbers)

## Project Conventions

### Code Style
- ES6+ JavaScript with modern syntax
- Classes for main components (Lexer, Parser, Compiler, CompilerContext)
- Descriptive variable names (avoid abbreviations)
- Comments for complex logic (especially in compiler)

### Error Handling
- Lexer/Parser: throw errors with line/column information
- Compiler: throw descriptive errors for unsupported operations
- Runtime: use EVM's `REVERT` opcode with error messages

### File Organization
- Keep opcodes separate (`opcodes.js`)
- One class per major component
- Examples in dedicated `examples/` directory
- Tests in `test/` directory

## Dependencies

**Production**:
- `js-sha3` (v0.9.3): Keccak-256 hashing for function selectors

**Development**:
- None (uses built-in Node.js test runner)

## Gotchas and Considerations

1. **Stack Depth**: EVM has 1024-deep stack limit. Deep nesting can hit this.
2. **Gas Costs**: Some opcodes are expensive (SSTORE, CALL). Be mindful in loops.
3. **Storage Layout**: def variables are allocated sequentially starting at slot 0.
4. **Selector Collisions**: Different function signatures can theoretically hash to same selector.
5. **BigInt Required**: Always use BigInt for numbers to avoid overflow/precision loss.
6. **Memory Safety**: No bounds checking on memory access. Use with care.
7. **Deployment Size**: Large contracts may exceed EVM's deployment size limit (24KB).

## Future Enhancement Ideas

- Optimize bytecode output (reduce redundant opcodes)
- Add macro system for code reuse
- Implement inline function optimization
- Support for Solidity-style interfaces
- Better error messages with source code context
- Integrated debugger/tracer
- Static analysis for common vulnerabilities

## Resources

- **EVM Opcodes**: [evm.codes](https://www.evm.codes/)
- **Ethereum Yellow Paper**: Formal EVM specification
- **Solidity ABI**: Understanding function selectors and encoding
- **Keccak-256**: Differs from standard SHA-3
- **js-sha3 docs**: For hash function API

## Project Status

This is a complete, working implementation suitable for:
- Educational purposes (understanding EVM compilation)
- Experimentation with functional smart contracts
- Research into alternative contract languages
- Prototyping and proof-of-concepts

**Not recommended for production** without extensive auditing and optimization.
