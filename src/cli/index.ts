#!/usr/bin/env node
import { Command } from 'commander';
import { initCommand } from './init.js';
import { serveCommand } from './serve.js';
import { addCommand } from './add.js';
import { removeCommand } from './remove.js';
import { listCommand } from './list.js';
import { runCommand } from './run.js';
import { doctorCommand } from './doctor.js';

const program = new Command();

program
  .name('vault-mcp')
  .description('MCP server for secret-safe LLM code execution')
  .version('0.1.0');

program.addCommand(initCommand);
program.addCommand(serveCommand);
program.addCommand(addCommand);
program.addCommand(removeCommand);
program.addCommand(listCommand);
program.addCommand(runCommand);
program.addCommand(doctorCommand);

program.parse();
