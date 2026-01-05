const { Lexer } = require('../src/lexer')
const { Parser } = require('../src/parser')
const { Compiler } = require('../src/compiler')
const { compileToHex } = require('../src/index')

function test(name, fn) {
  try {
    fn()
    console.log(`✓ ${name}`)
  } catch (error) {
    console.log(`✗ ${name}`)
    console.log(`  ${error.message}`)
    process.exitCode = 1
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed')
  }
}

console.log('Lexer Tests\n')

test('tokenizes numbers', () => {
  const lexer = new Lexer('42 0x1234')
  const tokens = lexer.tokenize()
  assert(tokens[0].type === 'NUMBER')
  assert(tokens[0].value === '42')
  assert(tokens[1].type === 'HEX')
  assert(tokens[1].value === '0x1234')
})

test('tokenizes symbols', () => {
  const lexer = new Lexer('foo bar+ baz?')
  const tokens = lexer.tokenize()
  assert(tokens[0].value === 'foo')
  assert(tokens[1].value === 'bar+')
  assert(tokens[2].value === 'baz?')
})

test('tokenizes strings', () => {
  const lexer = new Lexer('"hello world"')
  const tokens = lexer.tokenize()
  assert(tokens[0].type === 'STRING')
  assert(tokens[0].value === 'hello world')
})

test('tokenizes parentheses', () => {
  const lexer = new Lexer('(+ 1 2)')
  const tokens = lexer.tokenize()
  assert(tokens[0].type === 'LPAREN')
  assert(tokens[4].type === 'RPAREN')
})

test('handles comments', () => {
  const lexer = new Lexer('; comment\n42')
  const tokens = lexer.tokenize()
  assert(tokens[0].type === 'NUMBER')
  assert(tokens[0].value === '42')
})

console.log('\nParser Tests\n')

test('parses numbers', () => {
  const lexer = new Lexer('42')
  const parser = new Parser(lexer.tokenize())
  const ast = parser.parse()
  assert(ast[0].type === 'NUMBER')
  assert(ast[0].value === 42n)
})

test('parses lists', () => {
  const lexer = new Lexer('(+ 1 2)')
  const parser = new Parser(lexer.tokenize())
  const ast = parser.parse()
  assert(ast[0].type === 'LIST')
  assert(ast[0].children.length === 3)
  assert(ast[0].children[0].value === '+')
})

test('parses nested lists', () => {
  const lexer = new Lexer('(+ (* 2 3) 4)')
  const parser = new Parser(lexer.tokenize())
  const ast = parser.parse()
  assert(ast[0].children[1].type === 'LIST')
  assert(ast[0].children[1].children[0].value === '*')
})

test('parses vectors', () => {
  const lexer = new Lexer('[a b c]')
  const parser = new Parser(lexer.tokenize())
  const ast = parser.parse()
  assert(ast[0].type === 'VECTOR')
  assert(ast[0].children.length === 3)
})

console.log('\nCompiler Tests\n')

test('compiles addition', () => {
  const bytecode = compileToHex('(+ 1 2)')
  assert(bytecode.startsWith('0x'))
  assert(bytecode.length > 2)
})

test('compiles subtraction', () => {
  const bytecode = compileToHex('(- 10 5)')
  assert(bytecode.includes('03')) // SUB opcode
})

test('compiles multiplication', () => {
  const bytecode = compileToHex('(* 3 4)')
  assert(bytecode.includes('02')) // MUL opcode
})

test('compiles nested expressions', () => {
  const bytecode = compileToHex('(+ (* 2 3) 4)')
  assert(bytecode.length > 10)
})

test('compiles if statements', () => {
  const bytecode = compileToHex('(if (> 5 3) 1 0)')
  assert(bytecode.includes('57')) // JUMPI opcode
})

test('compiles let bindings', () => {
  const bytecode = compileToHex('(let [x 10] (+ x 1))')
  assert(bytecode.length > 0)
})

test('compiles caller builtin', () => {
  const bytecode = compileToHex('(caller)')
  assert(bytecode.includes('33')) // CALLER opcode
})

test('compiles storage operations', () => {
  const bytecode = compileToHex('(sstore 0 42)')
  assert(bytecode.includes('55')) // SSTORE opcode
})

test('compiles require', () => {
  const bytecode = compileToHex('(require (> 5 0))')
  assert(bytecode.includes('fd')) // REVERT opcode
})

test('compiles >= operator', () => {
  const bytecode = compileToHex('(>= 5 3)')
  assert(bytecode.includes('10')) // LT opcode
  assert(bytecode.includes('15')) // ISZERO opcode
})

test('compiles <= operator', () => {
  const bytecode = compileToHex('(<= 3 5)')
  assert(bytecode.includes('11')) // GT opcode
  assert(bytecode.includes('15')) // ISZERO opcode
})

test('compiles != operator', () => {
  const bytecode = compileToHex('(!= 5 3)')
  assert(bytecode.includes('14')) // EQ opcode
  assert(bytecode.includes('15')) // ISZERO opcode
})

test('compiles addmod opcode', () => {
  const bytecode = compileToHex('(addmod 10 5 3)')
  assert(bytecode.includes('08')) // ADDMOD opcode
})

test('compiles mulmod opcode', () => {
  const bytecode = compileToHex('(mulmod 10 5 3)')
  assert(bytecode.includes('09')) // MULMOD opcode
})

test('compiles sdiv opcode', () => {
  const bytecode = compileToHex('(sdiv 10 2)')
  assert(bytecode.includes('05')) // SDIV opcode
})

test('compiles signextend opcode', () => {
  const bytecode = compileToHex('(signextend 0 0xff)')
  assert(bytecode.includes('0b')) // SIGNEXTEND opcode
})

test('compiles byte opcode', () => {
  const bytecode = compileToHex('(byte 0 0x1234)')
  assert(bytecode.includes('1a')) // BYTE opcode
})

test('compiles blockhash opcode', () => {
  const bytecode = compileToHex('(blockhash 100)')
  assert(bytecode.includes('40')) // BLOCKHASH opcode
})

test('compiles extcodesize opcode', () => {
  const bytecode = compileToHex('(extcodesize 0x1234)')
  assert(bytecode.includes('3b')) // EXTCODESIZE opcode
})

test('compiles extcodehash opcode', () => {
  const bytecode = compileToHex('(extcodehash 0x1234)')
  assert(bytecode.includes('3f')) // EXTCODEHASH opcode
})

test('compiles returndatasize opcode', () => {
  const bytecode = compileToHex('(returndatasize)')
  assert(bytecode.includes('3d')) // RETURNDATASIZE opcode
})

test('compiles gaslimit opcode', () => {
  const bytecode = compileToHex('(gaslimit)')
  assert(bytecode.includes('45')) // GASLIMIT opcode
})

test('compiles prevrandao opcode', () => {
  const bytecode = compileToHex('(prevrandao)')
  assert(bytecode.includes('44')) // PREVRANDAO opcode
})

test('compiles msize opcode', () => {
  const bytecode = compileToHex('(msize)')
  assert(bytecode.includes('59')) // MSIZE opcode
})

test('compiles pc opcode', () => {
  const bytecode = compileToHex('(pc)')
  assert(bytecode.includes('58')) // PC opcode
})

console.log('\nIntegration Tests\n')

test('compiles counter contract', () => {
  const source = `
    (contract Counter
      (external "get()" []
        (mstore 0 (sload 0))
        (return 0 32))
      (external "increment()" []
        (sstore 0 (+ (sload 0) 1))
        (stop)))
  `
  const bytecode = compileToHex(source)
  assert(bytecode.length > 50)
})

test('compiles with deployment bytecode', () => {
  const source = '(+ 1 2)'
  const bytecode = compileToHex(source, { deploy: true })
  assert(bytecode.includes('39')) // CODECOPY opcode
})

console.log('\n')
