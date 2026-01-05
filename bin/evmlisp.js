#!/usr/bin/env node

const fs = require('fs')
const path = require('path')
const { compileToHex } = require('../src/index')

const args = process.argv.slice(2)

if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log(`
EVMLisp - A Lisp-like language for the EVM

Usage: evmlisp [options] <file.lisp>

Options:
  -o, --output <file>   Write output to file
  -d, --deploy          Include deployment bytecode
  -h, --help            Show this help message

Example:
  evmlisp contract.lisp
  evmlisp -d -o contract.bin contract.lisp
`)
  process.exit(0)
}

let inputFile = null
let outputFile = null
let deploy = false

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '-o' || arg === '--output') {
    outputFile = args[++i]
  } else if (arg === '-d' || arg === '--deploy') {
    deploy = true
  } else if (!arg.startsWith('-')) {
    inputFile = arg
  }
}

if (!inputFile) {
  console.error('Error: No input file specified')
  process.exit(1)
}

try {
  const source = fs.readFileSync(inputFile, 'utf8')
  const bytecode = compileToHex(source, { deploy })

  if (outputFile) {
    fs.writeFileSync(outputFile, bytecode)
    console.log(`Compiled to ${outputFile}`)
  } else {
    console.log(bytecode)
  }
} catch (error) {
  console.error(`Error: ${error.message}`)
  process.exit(1)
}
