// This is the renderer process that runs when authentication is successful (Think of it as the "success" page)

import * as logger from "./utils/logger";

class SuccessRenderer {
  private userEmail: string;

  constructor(userEmail: string) {
    this.userEmail = userEmail;
    this.init();
  }

  private init(): void {
    logger.info(`SuccessRenderer: Initialized for user ${this.userEmail}`);
    this.setupLogoutButton();
    this.loadGrafana();
  }

  private setupLogoutButton(): void {
    const logoutButton = document.getElementById("logoutButton");
    if (logoutButton) {
      logoutButton.addEventListener("click", () => {
        logger.info("SuccessRenderer: Logout button clicked");
        sessionStorage.removeItem("authenticatedUserEmail");
        window.location.href = "./index.html";
      });
    }
  }

  private loadGrafana(): void {
    const webview = document.getElementById("grafanaWebview") as any;
    const progressBar = document.getElementById("progressBar");

    if (!webview) {
      logger.error("SuccessRenderer: grafanaWebview element not found!");
      return;
    }

    const grafanaUrl = `https://public.scurid.com/observer/d/e7592ba6-0d95-4ebf-bfab-5c7140af9a75/all-in-one?orgId=1&theme=dark&kiosk&from=now-1h&to=now&refresh=5s`;

    // Set partition for the webview
    webview.setAttribute("partition", "persist:grafana");

    webview.addEventListener("did-start-loading", () => {
      logger.info("SuccessRenderer: Grafana webview started loading");
      if (progressBar) {
        progressBar.classList.remove("hidden");
        progressBar.classList.add("indeterminate");
      }
    });

    webview.addEventListener("did-stop-loading", () => {
      logger.info("SuccessRenderer: Grafana webview finished loading");
      if (progressBar) {
        progressBar.classList.add("hidden");
        progressBar.classList.remove("indeterminate");
      }
    });

    webview.addEventListener("did-fail-load", (event: any) => {
      logger.error(
        `SuccessRenderer: Grafana webview failed to load: ${event.errorDescription} (code: ${event.errorCode})`,
      );
    });

    webview.addEventListener("console-message", (e: any) => {
      logger.info(
        `SuccessRenderer: Grafana webview console message: ${e.message} (line: ${e.line})`,
      );
    });

    const loadUrl = () => {
      logger.info(`SuccessRenderer: Loading Grafana URL: ${grafanaUrl}`);
      webview.src = grafanaUrl;
    };

    if (webview.partition) {
      loadUrl();
    } else {
      webview.addEventListener("dom-ready", loadUrl, { once: true });
    }
  }
}

// Initialize the renderer when the DOM is ready
logger.info(
  "SuccessRenderer: Script loaded, retrieving user email from sessionStorage",
);
const userEmail = sessionStorage.getItem("authenticatedUserEmail");

if (!userEmail) {
  logger.error(
    "SuccessRenderer: No authenticated user email found in sessionStorage, redirecting to index",
  );
  window.location.href = "./index.html";
} else {
  logger.info(
    `SuccessRenderer: Creating SuccessRenderer for user: ${userEmail}`,
  );
  const successRenderer = new SuccessRenderer(userEmail);
  (window as any).successRenderer = successRenderer;
}
