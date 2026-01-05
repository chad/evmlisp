const { Lexer } = require('./lexer')
const { Parser } = require('./parser')
const { Compiler } = require('./compiler')

function compile(source, options = {}) {
  const lexer = new Lexer(source)
  const tokens = lexer.tokenize()
  
  const parser = new Parser(tokens)
  const ast = parser.parse()
  
  const compiler = new Compiler()
  
  if (options.deploy) {
    return compiler.compileWithDeployment(ast)
  }
  
  return compiler.compile(ast)
}

function compileToHex(source, options = {}) {
  const bytecode = compile(source, options)
  return '0x' + bytecode.toString('hex')
}

module.exports = {
  compile,
  compileToHex,
  Lexer,
  Parser,
  Compiler,
}
