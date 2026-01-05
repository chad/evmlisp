const { NodeType } = require('./parser')
const { OPCODES, pushN, dupN, swapN } = require('./opcodes')

class CompilerContext {
  constructor() {
    this.bytecode = []
    this.labels = new Map()
    this.labelRefs = []
    this.variables = new Map()
    this.storageSlots = new Map()
    this.nextStorageSlot = 0
    this.stackDepth = 0
    this.functions = new Map()
    this.currentFunction = null
  }

  emit(byte) {
    this.bytecode.push(byte)
  }

  emitBytes(bytes) {
    for (const b of bytes) {
      this.bytecode.push(b)
    }
  }

  currentOffset() {
    return this.bytecode.length
  }

  defineLabel(name) {
    this.labels.set(name, this.currentOffset())
  }

  refLabel(name, size = 3) {
    // Default to PUSH3 (3 bytes = 16MB max) instead of PUSH2 (2 bytes = 64KB max)
    // This prevents issues with larger contracts exceeding the 64KB limit
    this.labelRefs.push({
      name,
      offset: this.currentOffset(),
      size,
    })
    for (let i = 0; i < size; i++) {
      this.emit(0x00)
    }
  }

  resolve() {
    for (const ref of this.labelRefs) {
      const addr = this.labels.get(ref.name)
      if (addr === undefined) {
        throw new Error(`Undefined label: ${ref.name}`)
      }
      for (let i = 0; i < ref.size; i++) {
        this.bytecode[ref.offset + i] = (addr >> (8 * (ref.size - 1 - i))) & 0xff
      }
    }
  }

  pushValue(value) {
    if (value === 0n) {
      this.emit(OPCODES.PUSH0)
      return
    }

    const bytes = []
    let v = value
    while (v > 0n) {
      bytes.unshift(Number(v & 0xffn))
      v >>= 8n
    }

    this.emit(pushN(bytes.length))
    this.emitBytes(bytes)
  }

  getStorageSlot(name) {
    if (!this.storageSlots.has(name)) {
      // Reserve slots 0-999 for def variables to minimize collision risk with mapping hashes
      // Mappings should use Keccak-256 with slots >= 1000 as base
      if (this.nextStorageSlot >= 1000) {
        throw new Error(`Storage slot limit exceeded: maximum 1000 def variables allowed. ` +
          `This limit exists to prevent collisions with mapping storage (which uses Keccak-256 hashing).`)
      }
      this.storageSlots.set(name, this.nextStorageSlot++)
    }
    return this.storageSlots.get(name)
  }
}

class Compiler {
  constructor() {
    this.builtins = this.initBuiltins()
  }

  initBuiltins() {
    return {
      '+': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.ADD),
      '-': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SUB),
      '*': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.MUL),
      '/': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.DIV),
      'mod': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.MOD),
      'exp': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.EXP),
      'addmod': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.ADDMOD),
      'mulmod': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.MULMOD),
      'sdiv': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SDIV),
      'smod': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SMOD),
      'signextend': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SIGNEXTEND),
      
      '<': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.LT),
      '>': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.GT),
      '=': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.EQ),
      'eq': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.EQ),
      'lt': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.LT),
      'gt': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.GT),
      'slt': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SLT),
      'sgt': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SGT),
      '>=': (ctx, args) => this.compileGte(ctx, args),
      '<=': (ctx, args) => this.compileLte(ctx, args),
      '!=': (ctx, args) => this.compileNeq(ctx, args),
      
      'and': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.AND),
      'or': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.OR),
      'xor': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.XOR),
      'not': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.NOT),
      'iszero': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.ISZERO),
      
      'shl': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SHL),
      'shr': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SHR),
      'sar': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SAR),
      'byte': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.BYTE),
      
      'keccak256': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.KECCAK256),

      'caller': (ctx, args) => ctx.emit(OPCODES.CALLER),
      'callvalue': (ctx, args) => ctx.emit(OPCODES.CALLVALUE),
      'calldataload': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.CALLDATALOAD),
      'calldatasize': (ctx, args) => ctx.emit(OPCODES.CALLDATASIZE),
      'calldatacopy': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.CALLDATACOPY),
      'address': (ctx, args) => ctx.emit(OPCODES.ADDRESS),
      'balance': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.BALANCE),
      'origin': (ctx, args) => ctx.emit(OPCODES.ORIGIN),
      'gasprice': (ctx, args) => ctx.emit(OPCODES.GASPRICE),
      'gas': (ctx, args) => ctx.emit(OPCODES.GAS),
      'coinbase': (ctx, args) => ctx.emit(OPCODES.COINBASE),
      'timestamp': (ctx, args) => ctx.emit(OPCODES.TIMESTAMP),
      'number': (ctx, args) => ctx.emit(OPCODES.NUMBER),
      'chainid': (ctx, args) => ctx.emit(OPCODES.CHAINID),
      'selfbalance': (ctx, args) => ctx.emit(OPCODES.SELFBALANCE),
      'basefee': (ctx, args) => ctx.emit(OPCODES.BASEFEE),
      'codesize': (ctx, args) => ctx.emit(OPCODES.CODESIZE),
      'blockhash': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.BLOCKHASH),
      'gaslimit': (ctx, args) => ctx.emit(OPCODES.GASLIMIT),
      'prevrandao': (ctx, args) => ctx.emit(OPCODES.PREVRANDAO),
      'extcodesize': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.EXTCODESIZE),
      'extcodecopy': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.EXTCODECOPY, 4),
      'extcodehash': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.EXTCODEHASH),
      'codecopy': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.CODECOPY),
      'returndatasize': (ctx, args) => ctx.emit(OPCODES.RETURNDATASIZE),
      'returndatacopy': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.RETURNDATACOPY),
      'pc': (ctx, args) => ctx.emit(OPCODES.PC),
      'msize': (ctx, args) => ctx.emit(OPCODES.MSIZE),
      'mcopy': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.MCOPY),

      'mload': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.MLOAD),
      'mstore': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.MSTORE),
      'mstore8': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.MSTORE8),
      'sload': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.SLOAD),
      'sstore': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.SSTORE),
      'tload': (ctx, args) => this.compileUnaryOp(ctx, args, OPCODES.TLOAD),
      'tstore': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.TSTORE),

      'return': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.RETURN),
      'revert': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.REVERT),
      'stop': (ctx, args) => ctx.emit(OPCODES.STOP),
      'invalid': (ctx, args) => ctx.emit(OPCODES.INVALID),

      'call': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.CALL, 7),
      'staticcall': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.STATICCALL, 6),
      'delegatecall': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.DELEGATECALL, 6),
      'create': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.CREATE),
      'create2': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.CREATE2, 4),

      'log0': (ctx, args) => this.compileBinaryOp(ctx, args, OPCODES.LOG0),
      'log1': (ctx, args) => this.compileTernaryOp(ctx, args, OPCODES.LOG1),
      'log2': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.LOG2, 4),
      'log3': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.LOG3, 5),
      'log4': (ctx, args) => this.compileNaryOp(ctx, args, OPCODES.LOG4, 6),

      'pop': (ctx, args) => {
        this.compileExpr(ctx, args[0])
        ctx.emit(OPCODES.POP)
      },

      'dup': (ctx, args) => {
        const n = Number(args[0].value)
        ctx.emit(dupN(n))
      },

      'swap': (ctx, args) => {
        const n = Number(args[0].value)
        ctx.emit(swapN(n))
      },

      'def': (ctx, args) => this.compileDef(ctx, args),
      'defn': (ctx, args) => this.compileDefn(ctx, args),
      'let': (ctx, args) => this.compileLet(ctx, args),
      'if': (ctx, args) => this.compileIf(ctx, args),
      'when': (ctx, args) => this.compileWhen(ctx, args),
      'cond': (ctx, args) => this.compileCond(ctx, args),
      'do': (ctx, args) => this.compileDo(ctx, args),
      'loop': (ctx, args) => this.compileLoop(ctx, args),

      'contract': (ctx, args) => this.compileContract(ctx, args),
      'storage': (ctx, args) => this.compileStorage(ctx, args),
      'function': (ctx, args) => this.compileFunction(ctx, args),
      'external': (ctx, args) => this.compileExternal(ctx, args),
      
      'selector': (ctx, args) => this.compileSelector(ctx, args),
      'abi-decode': (ctx, args) => this.compileAbiDecode(ctx, args),
      'abi-encode': (ctx, args) => this.compileAbiEncode(ctx, args),
      'abi-encode-string': (ctx, args) => this.compileAbiEncodeString(ctx, args),
      'require': (ctx, args) => this.compileRequire(ctx, args),

      'asm': (ctx, args) => this.compileAsm(ctx, args),
    }
  }

  compileBinaryOp(ctx, args, opcode) {
    if (args.length !== 2) {
      throw new Error(`Binary operation requires 2 arguments, got ${args.length}`)
    }
    this.compileExpr(ctx, args[1])
    this.compileExpr(ctx, args[0])
    ctx.emit(opcode)
  }

  compileUnaryOp(ctx, args, opcode) {
    if (args.length !== 1) {
      throw new Error(`Unary operation requires 1 argument, got ${args.length}`)
    }
    this.compileExpr(ctx, args[0])
    ctx.emit(opcode)
  }

  compileTernaryOp(ctx, args, opcode) {
    if (args.length !== 3) {
      throw new Error(`Ternary operation requires 3 arguments, got ${args.length}`)
    }
    this.compileExpr(ctx, args[2])
    this.compileExpr(ctx, args[1])
    this.compileExpr(ctx, args[0])
    ctx.emit(opcode)
  }

  compileGte(ctx, args) {
    // a >= b is equivalent to NOT(a < b)
    if (args.length !== 2) {
      throw new Error(`>= operation requires 2 arguments, got ${args.length}`)
    }
    this.compileExpr(ctx, args[1])
    this.compileExpr(ctx, args[0])
    ctx.emit(OPCODES.LT)
    ctx.emit(OPCODES.ISZERO)
  }

  compileLte(ctx, args) {
    // a <= b is equivalent to NOT(a > b)
    if (args.length !== 2) {
      throw new Error(`<= operation requires 2 arguments, got ${args.length}`)
    }
    this.compileExpr(ctx, args[1])
    this.compileExpr(ctx, args[0])
    ctx.emit(OPCODES.GT)
    ctx.emit(OPCODES.ISZERO)
  }

  compileNeq(ctx, args) {
    // a != b is equivalent to NOT(a == b)
    if (args.length !== 2) {
      throw new Error(`!= operation requires 2 arguments, got ${args.length}`)
    }
    this.compileExpr(ctx, args[1])
    this.compileExpr(ctx, args[0])
    ctx.emit(OPCODES.EQ)
    ctx.emit(OPCODES.ISZERO)
  }

  compileNaryOp(ctx, args, opcode, n) {
    if (args.length !== n) {
      throw new Error(`Operation requires ${n} arguments, got ${args.length}`)
    }
    for (let i = n - 1; i >= 0; i--) {
      this.compileExpr(ctx, args[i])
    }
    ctx.emit(opcode)
  }

  compileDef(ctx, args) {
    const name = args[0].value
    const slot = ctx.getStorageSlot(name)
    this.compileExpr(ctx, args[1])
    ctx.pushValue(BigInt(slot))
    ctx.emit(OPCODES.SSTORE)
  }

  compileDefn(ctx, args) {
    const name = args[0].value
    const params = args[1].children.map(p => p.value)
    const body = args.slice(2)
    
    ctx.functions.set(name, {
      params,
      body,
      label: `fn_${name}`,
    })
  }

  compileLet(ctx, args) {
    const bindings = args[0].children
    const body = args.slice(1)
    const savedVars = new Map(ctx.variables)
    const startDepth = ctx.stackDepth
    const numBindings = bindings.length / 2

    // Push all binding values onto stack
    for (let i = 0; i < bindings.length; i += 2) {
      const name = bindings[i].value
      const value = bindings[i + 1]

      this.compileExpr(ctx, value)
      ctx.variables.set(name, ctx.stackDepth)
      ctx.stackDepth++
    }

    // Compile body expressions (only keep last result)
    if (body.length === 0) {
      throw new Error('let requires at least one body expression')
    }

    for (let i = 0; i < body.length - 1; i++) {
      this.compileExpr(ctx, body[i])
      ctx.emit(OPCODES.POP) // Discard intermediate results
    }
    this.compileExpr(ctx, body[body.length - 1])

    // Stack now has: [bindings...] [result]
    // We need to remove bindings but keep result
    // Strategy: SWAP result past all bindings, then POP bindings

    if (numBindings > 0) {
      // Move result to bottom (past all bindings)
      for (let i = 0; i < numBindings; i++) {
        ctx.emit(OPCODES.SWAP1)
      }
      // Now stack is: [result] [bindings...]
      // Pop all bindings
      for (let i = 0; i < numBindings; i++) {
        ctx.emit(OPCODES.POP)
        ctx.stackDepth--
      }
    }

    ctx.variables = savedVars
  }

  compileIf(ctx, args) {
    const condition = args[0]
    const thenBranch = args[1]
    const elseBranch = args[2]

    const elseLabel = `else_${ctx.currentOffset()}`
    const endLabel = `end_${ctx.currentOffset()}`

    this.compileExpr(ctx, condition)
    ctx.emit(OPCODES.ISZERO)
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(elseLabel)
    ctx.emit(OPCODES.JUMPI)

    this.compileExpr(ctx, thenBranch)
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(endLabel)
    ctx.emit(OPCODES.JUMP)

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(elseLabel)
    if (elseBranch) {
      this.compileExpr(ctx, elseBranch)
    } else {
      ctx.pushValue(0n)
    }

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(endLabel)
  }

  compileWhen(ctx, args) {
    const condition = args[0]
    const body = args.slice(1)

    const endLabel = `end_${ctx.currentOffset()}`

    this.compileExpr(ctx, condition)
    ctx.emit(OPCODES.ISZERO)
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(endLabel)
    ctx.emit(OPCODES.JUMPI)

    for (const expr of body) {
      this.compileExpr(ctx, expr)
    }

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(endLabel)
  }

  compileCond(ctx, args) {
    const endLabel = `cond_end_${ctx.currentOffset()}`
    const clauseLabels = []

    for (let i = 0; i < args.length; i++) {
      clauseLabels.push(`cond_clause_${ctx.currentOffset()}_${i}`)
    }

    for (let i = 0; i < args.length; i++) {
      const clause = args[i].children
      const condition = clause[0]
      const body = clause.slice(1)

      if (condition.value === 'else' || condition.value === 'true') {
        for (const expr of body) {
          this.compileExpr(ctx, expr)
        }
      } else {
        const nextLabel = i < args.length - 1 ? clauseLabels[i + 1] : endLabel

        this.compileExpr(ctx, condition)
        ctx.emit(OPCODES.ISZERO)
        ctx.emit(OPCODES.PUSH3)
        ctx.refLabel(nextLabel)
        ctx.emit(OPCODES.JUMPI)

        for (const expr of body) {
          this.compileExpr(ctx, expr)
        }

        ctx.emit(OPCODES.PUSH3)
        ctx.refLabel(endLabel)
        ctx.emit(OPCODES.JUMP)

        if (i < args.length - 1) {
          ctx.emit(OPCODES.JUMPDEST)
          ctx.defineLabel(clauseLabels[i + 1])
        }
      }
    }

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(endLabel)
  }

  compileDo(ctx, args) {
    for (let i = 0; i < args.length - 1; i++) {
      this.compileExpr(ctx, args[i])
      ctx.emit(OPCODES.POP)
    }
    if (args.length > 0) {
      this.compileExpr(ctx, args[args.length - 1])
    }
  }

  compileLoop(ctx, args) {
    const startLabel = `loop_${ctx.currentOffset()}`
    
    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(startLabel)
    
    for (const expr of args) {
      this.compileExpr(ctx, expr)
    }
    
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(startLabel)
    ctx.emit(OPCODES.JUMP)
  }

  compileStorage(ctx, args) {
    const name = args[0].value
    const slot = ctx.getStorageSlot(name)
    
    if (args.length > 1) {
      this.compileExpr(ctx, args[1])
      ctx.pushValue(BigInt(slot))
      ctx.emit(OPCODES.SSTORE)
    } else {
      ctx.pushValue(BigInt(slot))
      ctx.emit(OPCODES.SLOAD)
    }
  }

  compileSelector(ctx, args) {
    const sig = args[0].value
    const hash = this.keccak256(sig)
    const selector = hash.slice(0, 4)
    ctx.pushValue(BigInt('0x' + Buffer.from(selector).toString('hex')))
  }

  keccak256(str) {
    const { keccak256 } = require('js-sha3')
    return Buffer.from(keccak256.arrayBuffer(str))
  }

  compileAbiDecode(ctx, args) {
    const offset = args[0]
    this.compileExpr(ctx, offset)
    ctx.emit(OPCODES.CALLDATALOAD)
  }

  compileAbiEncode(ctx, args) {
    for (let i = args.length - 1; i >= 0; i--) {
      const offset = i * 32
      this.compileExpr(ctx, args[i])
      ctx.pushValue(BigInt(offset))
      ctx.emit(OPCODES.MSTORE)
    }
    ctx.pushValue(BigInt(args.length * 32))
    ctx.pushValue(0n)
  }

  compileAbiEncodeString(ctx, args) {
    // Encodes string to memory in ABI format: [offset][length][data...]
    // Args: memoryOffset string
    // Writes at memoryOffset: offset pointer (32), then at offset+32: length (32), then data (padded)
    if (args.length !== 2) {
      throw new Error('abi-encode-string requires 2 arguments: memoryOffset and string')
    }

    const memOffset = args[0]
    const strNode = args[1]

    if (strNode.type !== NodeType.STRING) {
      throw new Error('abi-encode-string second argument must be a string literal')
    }

    const str = strNode.value
    const bytes = Buffer.from(str, 'utf8')
    const length = bytes.length
    const paddedLength = Math.ceil(length / 32) * 32

    // Write offset pointer (always 32 for single string)
    this.compileExpr(ctx, memOffset)
    ctx.emit(OPCODES.DUP1) // Keep memOffset for later
    ctx.pushValue(32n)
    ctx.emit(OPCODES.MSTORE)

    // Write length at offset + 32
    ctx.pushValue(32n)
    ctx.emit(OPCODES.ADD)
    ctx.emit(OPCODES.DUP1) // Keep data start position
    ctx.pushValue(BigInt(length))
    ctx.emit(OPCODES.MSTORE)

    // Write data starting at offset + 64
    let dataOffset = 32
    for (let i = 0; i < length; i += 32) {
      const chunk = bytes.slice(i, Math.min(i + 32, length))
      let value = 0n
      for (const b of chunk) {
        value = (value << 8n) | BigInt(b)
      }
      // Left-align (pad right with zeros)
      value <<= BigInt((32 - chunk.length) * 8)

      ctx.pushValue(BigInt(dataOffset))
      ctx.emit(OPCODES.ADD)
      ctx.pushValue(value)
      ctx.pushValue(BigInt(32 + dataOffset))
      ctx.emit(OPCODES.MSTORE)
      dataOffset += 32
    }

    // Return total size
    ctx.pushValue(BigInt(32 + 32 + paddedLength))
  }

  compileRequire(ctx, args) {
    const condition = args[0]
    const errorLabel = `require_fail_${ctx.currentOffset()}`
    const okLabel = `require_ok_${ctx.currentOffset()}`

    this.compileExpr(ctx, condition)
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(okLabel)
    ctx.emit(OPCODES.JUMPI)

    ctx.pushValue(0n)
    ctx.pushValue(0n)
    ctx.emit(OPCODES.REVERT)

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(okLabel)
  }

  compileContract(ctx, args) {
    const name = args[0].value
    const body = args.slice(1)
    
    ctx.emit(OPCODES.PUSH1)
    ctx.emit(0x04)
    ctx.emit(OPCODES.CALLDATASIZE)
    ctx.emit(OPCODES.LT)
    ctx.emit(OPCODES.PUSH3)
    const fallbackRef = ctx.currentOffset()
    ctx.emit(0x00)
    ctx.emit(0x00)
    ctx.emit(OPCODES.JUMPI)

    ctx.pushValue(0n)
    ctx.emit(OPCODES.CALLDATALOAD)
    ctx.pushValue(BigInt('0xe0'))
    ctx.emit(OPCODES.SHR)

    for (const expr of body) {
      this.compileExpr(ctx, expr)
    }

    const fallbackAddr = ctx.currentOffset()
    ctx.bytecode[fallbackRef] = (fallbackAddr >> 8) & 0xff
    ctx.bytecode[fallbackRef + 1] = fallbackAddr & 0xff
    
    ctx.emit(OPCODES.JUMPDEST)
    ctx.pushValue(0n)
    ctx.pushValue(0n)
    ctx.emit(OPCODES.REVERT)
  }

  compileExternal(ctx, args) {
    const sig = args[0].value
    const params = args[1]?.children || []
    const body = args.slice(2)
    
    const hash = this.keccak256(sig)
    const selector = BigInt('0x' + Buffer.from(hash.slice(0, 4)).toString('hex'))
    
    const skipLabel = `skip_${sig}_${ctx.currentOffset()}`
    
    ctx.emit(OPCODES.DUP1)
    ctx.pushValue(selector)
    ctx.emit(OPCODES.EQ)
    ctx.emit(OPCODES.ISZERO)
    ctx.emit(OPCODES.PUSH3)
    ctx.refLabel(skipLabel)
    ctx.emit(OPCODES.JUMPI)

    // Validate calldata size (must be at least 4 + params.length * 32 bytes)
    if (params.length > 0) {
      const requiredSize = 4 + params.length * 32
      ctx.emit(OPCODES.CALLDATASIZE)
      ctx.pushValue(BigInt(requiredSize))
      ctx.emit(OPCODES.LT)
      ctx.emit(OPCODES.ISZERO)
      // If size check fails, revert
      const sizeOkLabel = `size_ok_${ctx.currentOffset()}`
      ctx.emit(OPCODES.PUSH3)
      ctx.refLabel(sizeOkLabel)
      ctx.emit(OPCODES.JUMPI)
      ctx.pushValue(0n)
      ctx.pushValue(0n)
      ctx.emit(OPCODES.REVERT)
      ctx.emit(OPCODES.JUMPDEST)
      ctx.defineLabel(sizeOkLabel)
    }

    for (let i = 0; i < params.length; i++) {
      const param = params[i].value
      ctx.pushValue(BigInt(4 + i * 32))
      ctx.emit(OPCODES.CALLDATALOAD)
      ctx.variables.set(param, ctx.stackDepth)
      ctx.stackDepth++
    }

    for (const expr of body) {
      this.compileExpr(ctx, expr)
    }

    ctx.emit(OPCODES.JUMPDEST)
    ctx.defineLabel(skipLabel)
    
    for (let i = 0; i < params.length; i++) {
      ctx.stackDepth--
    }
    ctx.variables = new Map()
  }

  compileFunction(ctx, args) {
    const name = args[0].value
    const params = args[1]?.children || []
    const body = args.slice(2)
    
    ctx.functions.set(name, { params, body })
  }

  compileAsm(ctx, args) {
    for (const arg of args) {
      if (arg.type === NodeType.SYMBOL) {
        const opcode = OPCODES[arg.value.toUpperCase()]
        if (opcode !== undefined) {
          ctx.emit(opcode)
        } else {
          throw new Error(`Unknown opcode: ${arg.value}`)
        }
      } else if (arg.type === NodeType.NUMBER || arg.type === NodeType.HEX) {
        ctx.pushValue(arg.value)
      }
    }
  }

  compileExpr(ctx, node) {
    switch (node.type) {
      case NodeType.NUMBER:
      case NodeType.HEX:
        ctx.pushValue(node.value)
        break

      case NodeType.STRING:
        // NOTE: This pushes raw string bytes as 32-byte chunks (left-aligned).
        // For proper ABI encoding (function params/returns), use abi-encode-string helper instead.
        // This is suitable for inline string literals used with keccak256 or similar.
        const bytes = Buffer.from(node.value, 'utf8')
        if (bytes.length === 0) {
          ctx.pushValue(0n)
        } else {
          for (let i = 0; i < bytes.length; i += 32) {
            const chunk = bytes.slice(i, Math.min(i + 32, bytes.length))
            let value = 0n
            for (const b of chunk) {
              value = (value << 8n) | BigInt(b)
            }
            value <<= BigInt((32 - chunk.length) * 8)
            ctx.pushValue(value)
          }
        }
        break

      case NodeType.SYMBOL:
        if (ctx.variables.has(node.value)) {
          const depth = ctx.stackDepth - ctx.variables.get(node.value)
          if (depth <= 16) {
            ctx.emit(dupN(depth))
          } else {
            throw new Error(`Variable ${node.value} is too deep in the stack`)
          }
        } else if (ctx.storageSlots.has(node.value)) {
          const slot = ctx.storageSlots.get(node.value)
          ctx.pushValue(BigInt(slot))
          ctx.emit(OPCODES.SLOAD)
        } else if (node.value === 'true') {
          ctx.pushValue(1n)
        } else if (node.value === 'false') {
          ctx.pushValue(0n)
        } else if (node.value === 'nil') {
          ctx.pushValue(0n)
        } else {
          throw new Error(`Unknown symbol: ${node.value}`)
        }
        break

      case NodeType.LIST:
        if (node.children.length === 0) {
          ctx.pushValue(0n)
          break
        }
        
        const first = node.children[0]
        if (first.type !== NodeType.SYMBOL) {
          throw new Error(`Expected function name, got ${first.type}`)
        }
        
        const fn = first.value
        const args = node.children.slice(1)
        
        if (this.builtins[fn]) {
          this.builtins[fn](ctx, args)
        } else if (ctx.functions.has(fn)) {
          const funcDef = ctx.functions.get(fn)
          const savedVars = new Map(ctx.variables)
          
          for (let i = 0; i < args.length; i++) {
            this.compileExpr(ctx, args[i])
            ctx.variables.set(funcDef.params[i], ctx.stackDepth)
            ctx.stackDepth++
          }
          
          for (const expr of funcDef.body) {
            this.compileExpr(ctx, expr)
          }
          
          ctx.variables = savedVars
          ctx.stackDepth -= args.length
        } else {
          throw new Error(`Unknown function: ${fn}`)
        }
        break

      case NodeType.VECTOR:
        for (const child of node.children) {
          this.compileExpr(ctx, child)
        }
        break

      default:
        throw new Error(`Unknown node type: ${node.type}`)
    }
  }

  compile(ast) {
    const ctx = new CompilerContext()
    
    for (const node of ast) {
      this.compileExpr(ctx, node)
    }
    
    ctx.resolve()
    return Buffer.from(ctx.bytecode)
  }

  compileWithDeployment(ast) {
    const runtime = this.compile(ast)
    
    const deployCtx = new CompilerContext()
    
    deployCtx.pushValue(BigInt(runtime.length))
    deployCtx.emit(OPCODES.DUP1)
    
    const codeOffset = 13 + this.pushSize(runtime.length)
    deployCtx.pushValue(BigInt(codeOffset))
    deployCtx.pushValue(0n)
    deployCtx.emit(OPCODES.CODECOPY)
    
    deployCtx.pushValue(0n)
    deployCtx.emit(OPCODES.RETURN)
    
    return Buffer.concat([Buffer.from(deployCtx.bytecode), runtime])
  }

  pushSize(value) {
    if (value === 0) return 1
    let size = 0
    while (value > 0) {
      size++
      value >>= 8
    }
    return size + 1
  }
}

module.exports = { Compiler, CompilerContext }
