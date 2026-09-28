// This is the renderer process that runs when application is started and connection to Edge Agent is successful (Think of it as the "home" page)

import {
  EdgeAgentConnectorService,
  DeviceUser,
  parseGrpcError,
} from "./services/edgeAgentConnectorService";

import * as logger from "./utils/logger";

class Renderer {
  private edgeagentConnectorService: EdgeAgentConnectorService;
  private currentUser: DeviceUser | null = null;
  private currentTrustStampSessionId: string | null = null;

  constructor() {
    logger.info("Renderer: started loading users");
    this.edgeagentConnectorService = new EdgeAgentConnectorService();
    this.init();
  }

  private init(): void {
    logger.info("Renderer: initial setup started");
    this.loadUsers();
  }

  async loadUsers(): Promise<void> {
    try {
      logger.info(
        "Renderer: loading users (fetching fresh data from Edge Agent)",
      );
      this.showLoading();

      const users = await this.edgeagentConnectorService.GetDeviceUsersReq();
      logger.info(`Renderer: loadUsers received ${users.length} users`);

      if (users.length === 0) {
        logger.info("Renderer: loadUsers didn't find any users");
        this.showEmpty();
      } else {
        logger.info("Renderer: loadUsers - showing users");
        this.showUsers(users);
      }
    } catch (error) {
      logger.error(`Renderer: loadUsers error: ${String(error)}`);
      this.showError(parseGrpcError(error));
    }
  }

  public reloadUsers(): void {
    logger.info(
      "Renderer: reloadUsers triggered from UI - forcing fresh fetch",
    );
    this.loadUsers();
  }

  private showLoading(): void {
    logger.info("Renderer: UI showLoading");
    document.getElementById("loadingState")?.classList.remove("hidden");
    document.getElementById("errorState")?.classList.add("hidden");
    document.getElementById("emptyState")?.classList.add("hidden");
    document.getElementById("usersGrid")?.classList.add("hidden");
  }

  private showError(message: string): void {
    logger.info(`Renderer: UI showError: ${message}`);
    document.getElementById("loadingState")?.classList.add("hidden");
    document.getElementById("errorState")?.classList.remove("hidden");
    document.getElementById("emptyState")?.classList.add("hidden");
    document.getElementById("usersGrid")?.classList.add("hidden");

    const errorMessage = document.getElementById("errorMessage");
    if (errorMessage) {
      errorMessage.textContent = message;
    }
  }

  private showEmpty(): void {
    logger.info("Renderer: UI showEmpty");
    document.getElementById("loadingState")?.classList.add("hidden");
    document.getElementById("errorState")?.classList.add("hidden");
    document.getElementById("emptyState")?.classList.remove("hidden");
    document.getElementById("usersGrid")?.classList.add("hidden");
  }

  private showUsers(users: DeviceUser[]): void {
    logger.info("Renderer: UI showUsers");
    document.getElementById("loadingState")?.classList.add("hidden");
    document.getElementById("errorState")?.classList.add("hidden");
    document.getElementById("emptyState")?.classList.add("hidden");

    const usersGrid = document.getElementById("usersGrid");
    if (!usersGrid) return;

    usersGrid.classList.remove("hidden");
    usersGrid.innerHTML = "";

    users.forEach((user) => {
      const userCard = this.createUserCard(user);
      usersGrid.appendChild(userCard);
    });
  }

  private createUserCard(user: DeviceUser): HTMLElement {
    const card = document.createElement("div");
    card.className = "user-card";
    card.setAttribute("role", "button");
    card.setAttribute("data-session-id", user.sessionId);

    card.onclick = () => {
      logger.info(`Renderer: user card clicked: ${user.email}`);
      this.handleUserClick(user);
    };

    const avatar = document.createElement("div");
    avatar.className = "user-avatar";
    avatar.textContent = user.email.charAt(0).toUpperCase();

    const info = document.createElement("div");
    info.className = "user-info";

    const email = document.createElement("div");
    email.className = "user-email";
    email.textContent = user.email;

    info.appendChild(email);

    card.appendChild(avatar);
    card.appendChild(info);

    return card;
  }

  private showLoadingOverlay(show: boolean): void {
    const overlay = document.getElementById("loadingOverlay");
    if (!overlay) return;

    if (show) {
      logger.info("Renderer: showing full-page loading overlay");
      overlay.classList.add("active");
    } else {
      logger.info("Renderer: hiding full-page loading overlay");
      overlay.classList.remove("active");
    }
  }

  /**
   * Extract the session_id parameter from a TrustStamp verification URL
   * Example: https://eu.orchestration.truststamp.net/?session_id=Q3V04JG&lang=en
   * Returns: Q3V04JG
   */
  private extractTrustStampSessionId(url: string): string | null {
    try {
      const urlObj = new URL(url);
      const sessionId = urlObj.searchParams.get("session_id");
      if (sessionId) {
        logger.info(
          `Renderer: extracted TrustStamp session ID from URL: ${sessionId}`,
        );
        return sessionId;
      } else {
        logger.error(
          `Renderer: could not find session_id parameter in URL: ${url}`,
        );
        return null;
      }
    } catch (error) {
      logger.error(`Renderer: error parsing TrustStamp URL: ${String(error)}`);
      return null;
    }
  }

  private async handleUserClick(user: DeviceUser): Promise<void> {
    this.currentUser = user;

    const skipAuth = process.env.SKIP_AUTH === "true";
    if (skipAuth) {
      logger.info(`Renderer: SKIP_AUTH enabled for ${user.email}`);
      this.navigateToSuccess(user.email);
      return;
    }

    this.showLoadingOverlay(true);

    try {
      logger.info("Renderer: calling biometricAuth");

      const verificationURL =
        await this.edgeagentConnectorService.biometricAuth(user.sessionId);
      logger.info(`Renderer: received verification URL: ${verificationURL}`);

      const trustStampSessionId =
        this.extractTrustStampSessionId(verificationURL);

      if (!trustStampSessionId) {
        throw new Error(
          "Failed to extract TrustStamp session ID from verification URL",
        );
      }

      // Store the TrustStamp session ID - THIS is what we need to check authorization with
      this.currentTrustStampSessionId = trustStampSessionId;
      logger.info(
        `Renderer: stored TrustStamp session ID for authorization check: ${trustStampSessionId}`,
      );

      this.showLoadingOverlay(false);

      await this.openWebView(verificationURL, user.email);

      // Check authorization using the TrustStamp session ID, NOT the Edge Agent session ID
      await this.checkAuthorization(user);
    } catch (error) {
      logger.error(`Renderer: biometric auth error: ${String(error)}`);
      this.showLoadingOverlay(false);
      this.showError(parseGrpcError(error));
    }
  }

  private openWebView(url: string, userEmail: string): Promise<void> {
    return new Promise((resolve) => {
      const webviewModal = document.getElementById("webviewModal");
      const webview = document.getElementById("webview") as any;
      const title = document.getElementById("webviewTitle");

      if (title) {
        title.textContent = `Authenticating: ${userEmail}`;
      }

      if (webviewModal) {
        webviewModal.classList.add("active");
      }

      if (webview) {
        logger.info(`Renderer: loading URL into webview: ${url}`);
        webview.src = url;
      }

      (window as any).webviewResolve = resolve;
    });
  }

  closeWebView(): void {
    const webviewModal = document.getElementById("webviewModal");

    logger.info("Renderer: closeWebView triggered");

    if (webviewModal) {
      webviewModal.classList.remove("active");
    }

    const resolve = (window as any).webviewResolve;
    if (resolve) {
      resolve();
      delete (window as any).webviewResolve;
    }
  }

  private async checkAuthorization(user: DeviceUser): Promise<void> {
    try {
      const sessionIdToCheck =
        this.currentTrustStampSessionId || user.sessionId;

      logger.info(
        `Renderer: checking authorization with sessionId: ${sessionIdToCheck}`,
      );

      const isAuthorised =
        await this.edgeagentConnectorService.isAuthorised(sessionIdToCheck);

      if (isAuthorised) {
        logger.info(
          `Renderer: user ${user.email} authorised with TrustStamp sessionId: ${sessionIdToCheck}`,
        );
        this.navigateToSuccess(user.email);
      } else {
        logger.warn(
          `Renderer: user ${user.email} NOT authorised with TrustStamp sessionId: ${sessionIdToCheck}`,
        );
        this.showAlert(
          "Authentication Failed",
          "We could not verify your identity. Please try again.",
        );
      }
    } catch (error) {
      logger.error(`Renderer: checkAuthorization error: ${String(error)}`);
      this.showAlert("System Error", parseGrpcError(error));
    } finally {
      // Clear the TrustStamp session ID after checking
      this.currentTrustStampSessionId = null;
    }
  }

  private navigateToSuccess(userEmail: string): void {
    logger.info(`Renderer: navigating to success for ${userEmail}`);
    sessionStorage.setItem("authenticatedUserEmail", userEmail);
    window.location.href = "./success.html";
  }

  private showAlert(title: string, message: string): void {
    logger.info(`Renderer: showing alert: ${title}`);

    const overlay = document.createElement("div");
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0, 0, 0, 0.6); display: flex; align-items: center;
        justify-content: center; z-index: 2000; backdrop-filter: blur(2px);
    `;

    const dialog = document.createElement("div");
    dialog.style.cssText = `
        background: white; border-radius: 12px; padding: 2rem;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3); max-width: 400px;
        text-align: center; font-family: -apple-system, sans-serif;
    `;

    const titleEl = document.createElement("h3");
    titleEl.textContent = title;
    titleEl.style.cssText = "margin: 0 0 10px 0; color: #333;";

    const msgEl = document.createElement("p");
    msgEl.textContent = message;
    msgEl.style.cssText = "color: #666; margin-bottom: 20px; line-height: 1.5;";

    const btn = document.createElement("button");
    btn.textContent = "Close";
    btn.style.cssText = `
        background: #007bff; color: white; border: none; padding: 10px 24px;
        border-radius: 6px; cursor: pointer; font-weight: 600;
    `;
    btn.onclick = () => overlay.remove();

    dialog.appendChild(titleEl);
    dialog.appendChild(msgEl);
    dialog.appendChild(btn);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
  }
}

const renderer = new Renderer();
(window as any).renderer = renderer;

(window as any).reloadUsers = (): void => {
  renderer.reloadUsers();
};
