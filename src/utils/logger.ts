// This is the loggin utility for the Electron application. It provides extensive loggin that matches somewhat what is found in our other projects

import * as fs from "fs";
import * as path from "path";

let logFilePath: string | null = null;

try {
  const electron = require("electron");
  if (electron && electron.app && typeof electron.app.getPath === "function") {
    const userDataPath = electron.app.getPath("userData");
    logFilePath = path.join(userDataPath, "scurid.log");
  }
} catch (error) {
  logFilePath = null;
}

function writeLog(level: string, mesage: string): void {
  const log = `${new Date().toISOString()} [${level}] ${mesage}\n`;
  if (level === "ERROR") {
    console.error(log);
  } else if (level === "WARN") {
    console.warn(log);
  } else {
    console.log(log);
  }

  if (logFilePath) {
    try {
      fs.appendFileSync(logFilePath, log);
    } catch (error) {
      console.error(`Failed to write log to file: ${String(error)}`);
    }
  }
}

export function info(message: string): void {
  writeLog("INFO", message);
}

export function warn(message: string): void {
  writeLog("WARN", message);
}

export function error(message: string): void {
  writeLog("ERROR", message);
}

export function debug(message: string): void {
  writeLog("DEBUG", message);
}
