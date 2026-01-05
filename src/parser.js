const { TokenType } = require('./lexer')

const NodeType = {
  NUMBER: 'NUMBER',
  HEX: 'HEX',
  STRING: 'STRING',
  SYMBOL: 'SYMBOL',
  KEYWORD: 'KEYWORD',
  LIST: 'LIST',
  VECTOR: 'VECTOR',
}

class ASTNode {
  constructor(type, value, children = [], meta = {}) {
    this.type = type
    this.value = value
    this.children = children
    this.meta = meta
  }
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens
    this.pos = 0
  }

  peek() {
    return this.tokens[this.pos]
  }

  advance() {
    return this.tokens[this.pos++]
  }

  expect(type) {
    const token = this.advance()
    if (token.type !== type) {
      throw new Error(`Expected ${type} but got ${token.type} at line ${token.line}:${token.column}`)
    }
    return token
  }

  parseAtom() {
    const token = this.advance()
    
    switch (token.type) {
      case TokenType.NUMBER:
        return new ASTNode(NodeType.NUMBER, BigInt(token.value), [], {
          line: token.line,
          column: token.column,
        })
      case TokenType.HEX:
        return new ASTNode(NodeType.HEX, BigInt(token.value), [], {
          line: token.line,
          column: token.column,
        })
      case TokenType.STRING:
        return new ASTNode(NodeType.STRING, token.value, [], {
          line: token.line,
          column: token.column,
        })
      case TokenType.SYMBOL:
        return new ASTNode(NodeType.SYMBOL, token.value, [], {
          line: token.line,
          column: token.column,
        })
      case TokenType.KEYWORD:
        return new ASTNode(NodeType.KEYWORD, token.value, [], {
          line: token.line,
          column: token.column,
        })
      default:
        throw new Error(`Unexpected token ${token.type} at line ${token.line}:${token.column}`)
    }
  }

  parseList() {
    const start = this.expect(TokenType.LPAREN)
    const children = []
    
    while (this.peek().type !== TokenType.RPAREN && this.peek().type !== TokenType.EOF) {
      children.push(this.parseExpr())
    }
    
    this.expect(TokenType.RPAREN)
    return new ASTNode(NodeType.LIST, null, children, {
      line: start.line,
      column: start.column,
    })
  }

  parseVector() {
    const start = this.expect(TokenType.LBRACKET)
    const children = []
    
    while (this.peek().type !== TokenType.RBRACKET && this.peek().type !== TokenType.EOF) {
      children.push(this.parseExpr())
    }
    
    this.expect(TokenType.RBRACKET)
    return new ASTNode(NodeType.VECTOR, null, children, {
      line: start.line,
      column: start.column,
    })
  }

  parseExpr() {
    const token = this.peek()
    
    switch (token.type) {
      case TokenType.LPAREN:
        return this.parseList()
      case TokenType.LBRACKET:
        return this.parseVector()
      default:
        return this.parseAtom()
    }
  }

  parse() {
    const program = []
    while (this.peek().type !== TokenType.EOF) {
      program.push(this.parseExpr())
    }
    return program
  }
}

module.exports = { Parser, ASTNode, NodeType }
