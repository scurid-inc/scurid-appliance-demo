// This is the main entry point for the Electron application. It is this that creates a window onces the electron engine is ready/spun up

import {
  app,
  BrowserWindow,
  screen,
  Event,
  RenderProcessGoneDetails,
  session,
} from "electron";
import * as path from "path";
import * as fs from "fs";
import * as logger from "./utils/logger";

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

process.env["ELECTRON_DISABLE_SECURITY_WARNINGS"] = "true";

logger.info("Main process started");

function createWindow(): void {
  logger.info("Creating a window");

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: width,
    height: height,
    fullscreen: true,
    kiosk: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true,
    },
  });

  function resolvePage(fileName: string): string {
    const candidates = [
      path.join(__dirname, "pages", fileName),
      path.join(__dirname, "..", "pages", fileName),
      path.join(__dirname, "..", "src", "pages", fileName),
      path.join(__dirname, "..", "..", "pages", fileName),
      path.join(__dirname, "..", "..", "src", "pages", fileName),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    return path.join(__dirname, "..", "pages", fileName);
  }

  const pagePath = resolvePage("index.html");
  logger.info(`Loading page from path: ${pagePath}`);
  mainWindow.loadFile(pagePath).catch((err: any) => {
    logger.error(`Failed to load page: ${String(err)}`);
  });

  mainWindow.webContents.on(
    "console-message",
    (
      event: Event,
      level: number,
      message: string,
      line: number,
      sourceId: string,
    ) => {
      logger.info(`Console message: ${message}`);
    },
  );

  mainWindow.webContents.on(
    "did-fail-load",
    (
      event: Event,
      errorCode: number,
      errorDescription: string,
      validateURL: string,
    ) => {
      logger.error(
        `Failed to load URL: ${validateURL}, Error ${errorCode}: ${errorDescription}`,
      );
    },
  );

  mainWindow.webContents.on(
    "render-process-gone",
    (event: Event, details: RenderProcessGoneDetails) => {
      logger.error(
        `Renderer process gone: reason=${details.reason} exitCode=${details.exitCode}`,
      );
    },
  );

  mainWindow.on("minimize", (event: Event) => {
    event.preventDefault();
    logger.info("Event: Minimize prevented");
    mainWindow?.setFullScreen(true);
  });

  mainWindow.on("restore", (event: Event) => {
    event.preventDefault();
    logger.info("Event: Restore prevented");
    mainWindow?.setFullScreen(true);
  });

  mainWindow.on("close", () => {
    logger.info("Event: Close triggered");
    mainWindow = null;
  });

  mainWindow.on("focus", () => {
    logger.info("Event: Window focused");
    mainWindow?.setFullScreen(true);
  });
}

function setupGrafanaAuthentication(): void {
  const grafanaSession = session.fromPartition("persist:grafana");

  const filter = {
    urls: ["https://public.scurid.com/*", "https://observer.scurid.com/*"],
  };

  const grafanaApiToken =
    "Bearer glsa_Mg7XbXmDELu3q8WglP4WQ6af4soi8Xcb_6116c629";

  grafanaSession.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    details.requestHeaders["Authorization"] = grafanaApiToken;
    callback({ requestHeaders: details.requestHeaders });
  });

  logger.info("Main: Grafana authentication configured for partition session");
}

app.whenReady().then(() => {
  logger.info("App is ready");

  setupGrafanaAuthentication();

  createWindow();

  app.on("activate", () => {
    logger.info("Event: App activated");
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  app.on("window-all-closed", () => {
    logger.info("Event: Window clsoed");
    app.quit();
  });

  app.on("before-quit", (event: Event) => {
    logger.info("Event: Before quit");
    if (!isQuitting) {
      logger.info("isQuitting is false -> preventing quit");
      event.preventDefault();
    }
  });
});

export function requestQuit(): void {
  logger.info("requestQuit called -> will quit app");
  isQuitting = true;
  app.quit();
}
