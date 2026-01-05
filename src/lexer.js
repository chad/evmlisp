const TokenType = {
  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  LBRACKET: 'LBRACKET',
  RBRACKET: 'RBRACKET',
  NUMBER: 'NUMBER',
  HEX: 'HEX',
  STRING: 'STRING',
  SYMBOL: 'SYMBOL',
  KEYWORD: 'KEYWORD',
  EOF: 'EOF',
}

class Token {
  constructor(type, value, line, column) {
    this.type = type
    this.value = value
    this.line = line
    this.column = column
  }
}

class Lexer {
  constructor(source) {
    this.source = source
    this.pos = 0
    this.line = 1
    this.column = 1
  }

  peek() {
    return this.source[this.pos] || null
  }

  advance() {
    const ch = this.source[this.pos++]
    if (ch === '\n') {
      this.line++
      this.column = 1
    } else {
      this.column++
    }
    return ch
  }

  skipWhitespace() {
    while (this.pos < this.source.length) {
      const ch = this.peek()
      if (/\s/.test(ch)) {
        this.advance()
      } else if (ch === ';') {
        while (this.peek() && this.peek() !== '\n') {
          this.advance()
        }
      } else {
        break
      }
    }
  }

  readString() {
    const startLine = this.line
    const startCol = this.column
    this.advance()
    let value = ''
    while (this.peek() && this.peek() !== '"') {
      if (this.peek() === '\\') {
        this.advance()
        const escape = this.advance()
        switch (escape) {
          case 'n': value += '\n'; break
          case 't': value += '\t'; break
          case 'r': value += '\r'; break
          case '"': value += '"'; break
          case '\\': value += '\\'; break
          default: value += escape
        }
      } else {
        value += this.advance()
      }
    }
    if (this.peek() !== '"') {
      throw new Error(`Unterminated string at line ${startLine}:${startCol}`)
    }
    this.advance()
    return new Token(TokenType.STRING, value, startLine, startCol)
  }

  readNumber() {
    const startLine = this.line
    const startCol = this.column
    let value = ''
    
    if (this.peek() === '0' && this.source[this.pos + 1] === 'x') {
      value += this.advance()
      value += this.advance()
      while (this.peek() && /[0-9a-fA-F]/.test(this.peek())) {
        value += this.advance()
      }
      return new Token(TokenType.HEX, value, startLine, startCol)
    }

    while (this.peek() && /[0-9]/.test(this.peek())) {
      value += this.advance()
    }
    return new Token(TokenType.NUMBER, value, startLine, startCol)
  }

  readSymbol() {
    const startLine = this.line
    const startCol = this.column
    let value = ''
    const symbolChars = /[a-zA-Z0-9_!?<>=+\-*/%&|^~@$]/
    
    while (this.peek() && symbolChars.test(this.peek())) {
      value += this.advance()
    }

    if (value.startsWith(':')) {
      return new Token(TokenType.KEYWORD, value.slice(1), startLine, startCol)
    }

    return new Token(TokenType.SYMBOL, value, startLine, startCol)
  }

  nextToken() {
    this.skipWhitespace()

    if (this.pos >= this.source.length) {
      return new Token(TokenType.EOF, null, this.line, this.column)
    }

    const ch = this.peek()
    const line = this.line
    const col = this.column

    switch (ch) {
      case '(':
        this.advance()
        return new Token(TokenType.LPAREN, '(', line, col)
      case ')':
        this.advance()
        return new Token(TokenType.RPAREN, ')', line, col)
      case '[':
        this.advance()
        return new Token(TokenType.LBRACKET, '[', line, col)
      case ']':
        this.advance()
        return new Token(TokenType.RBRACKET, ']', line, col)
      case '"':
        return this.readString()
      case ':':
        this.advance()
        const keyword = this.readSymbol()
        return new Token(TokenType.KEYWORD, keyword.value, line, col)
      default:
        if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(this.source[this.pos + 1]))) {
          return this.readNumber()
        }
        if (/[a-zA-Z_!?<>=+\-*/%&|^~@$]/.test(ch)) {
          return this.readSymbol()
        }
        throw new Error(`Unexpected character '${ch}' at line ${line}:${col}`)
    }
  }

  tokenize() {
    const tokens = []
    let token
    while ((token = this.nextToken()).type !== TokenType.EOF) {
      tokens.push(token)
    }
    tokens.push(token)
    return tokens
  }
}

module.exports = { Lexer, Token, TokenType }
