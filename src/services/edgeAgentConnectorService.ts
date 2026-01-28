import * as grpc from "@grpc/grpc-js";
import * as path from "path";
import * as fs from "fs";
import * as logger from "../utils/logger";
import * as pb from "../proto/edgeagent_pb";

export interface DeviceUser {
  email: string;
  sessionId: string;
}

export interface BiometricAuthResponse {
  verficationURL: string;
}
export interface IsAuthorisedResponse {
  status: boolean;
}

export class EdgeAgentConnectorService {
  private client: any;
  private host: string;
  private port: number;
  private callTimeoutMs: number = 7000;

  constructor(host: string = "localhost", port: number = 4040) {
    this.host = host;
    this.port = port;

    logger.info(
      `EdgeAgentConnectorService: constructing client to host:${this.host} port:${this.port}`,
    );
    this.initializeClient();
  }

  private initializeClient(): void {
    try {
      const genServicePath = path.join(
        __dirname,
        "..",
        "proto",
        "edgeagent_grpc_pb.js",
      );

      if (!fs.existsSync(genServicePath)) {
        throw new Error(
          "EdgeAgentConnectorService: the gRPC protocol isn't found",
        );
      }
      logger.info(
        `EdgeAgentConnectorService: loading generated gRPC protocol from ${genServicePath}`,
      );
      const serviceModule = require(genServicePath);
      const ClientCtor = serviceModule.ScuridEdgeAgentAPIClient;

      if (!ClientCtor) {
        throw new Error(
          "EdgeAgentConnectorService: not found in gRPC protocol",
        );
      }
      this.client = new ClientCtor(
        `${this.host}:${this.port}`,
        grpc.credentials.createInsecure(),
      );
      logger.info("EdgeAgentConnectorService: gRPC client initialized");
    } catch (error) {
      logger.error(
        `EdgeAgentConnectorService: failed to initialize gRPC client: ${String(
          error,
        )}`,
      );
      this.client = null;
    }
  }

  /*
   * Get list of users via gRPC
   * @returns The slice/list of users that are currently added to the Edge Agent
   */
  async GetDeviceUsersReq(): Promise<DeviceUser[]> {
    return new Promise((resolve, reject) => {
      logger.info(
        "EdgeAgentConnectorService: getDeviceUsers calling GetDeviceUsers",
      );
      if (!this.client) {
        const cErr = new Error("gRPC client not initialized");
        logger.error(
          "EdgeAgentConnectorService: gRPC client is not initialized when calling GetDeviceUsers",
        );
        reject(cErr);
        return;
      }

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        const tErr = new Error("GetDeviceUsers timed out");
        logger.error("EdgeAgentConnectorService: GetDeviceUsers timed out");
        reject(tErr);
      }, this.callTimeoutMs);

      const request = new pb.GetDeviceUsersReq();
      this.client.getDeviceUsers(
        request,
        (grpcErr: grpc.ServiceError | null, response: any) => {
          if (timedOut) return;
          clearTimeout(timer);
          if (grpcErr) {
            logger.error(
              "EdgeAgentConnectorService: getDeviceUsers has empty result (mapped)",
            );
            if (
              grpcErr.code === grpc.status.UNKNOWN &&
              grpcErr.message?.includes("agentDeviceUsers is empty")
            ) {
              logger.info("EdgeAgentConnectorService: getDeviceUsers is empty");
              resolve([]);
              return;
            }

            if (
              grpcErr.code === grpc.status.INTERNAL &&
              grpcErr.message?.includes("agent has no active device")
            ) {
              logger.info(
                "EdgeAgentConnectorService: getDeviceUsers has no active device, returning empty result",
              );
              resolve([]);
              return;
            }
            reject(grpcErr);
            return;
          }

          const users: DeviceUser[] = (response.getDeviceusersList() || []).map(
            (user: any) => ({
              email: user.getEmail(),
              sessionId: user.getSessionid(),
            }),
          );
          logger.info(
            `EdgeAgentConnectorSerivce: getDeviceUsers is return ${users.length} users`,
          );
          resolve(users);
        },
      );
    });
  }

  /*
   * Initiate biometric authentication for a user
   * @param sessionId is the session ID of the user
   * @returns The verification URL for biometric authentication
   */
  async biometricAuth(sessionID: string): Promise<string> {
    return new Promise((resolve, reject) => {
      logger.info(`EdgeAgentConnectorService: BiometricAuth started`);

      if (!this.client) {
        const icErr = new Error("gRPC client not initialized");
        logger.error(
          "EdgeAgentConnectorService: Client not initialzied when calling BiometricAuth",
        );
        reject(icErr);
        return;
      }

      const request = new pb.BiometricAuthReq();
      request.setId(sessionID);

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        const tError = new Error("BiometricAuth call timed out");
        logger.error("EdgeAgentConnectorService: BiometricAuth timed out");
        reject(tError);
      }, this.callTimeoutMs);

      this.client.biometricAuth(
        request,
        (err: grpc.ServiceError | null, response: any) => {
          if (timedOut) return;
          clearTimeout(timer);

          if (err) {
            logger.error(
              `EdgeAgentConnectorService: BiometricAuth error: ${String(err)}`,
            );
            reject(err);
            return;
          }

          logger.info(
            `EdgeAgentConnectorService: BiometricAuth recieved verification URL: ${response.getVerificationurl()}`,
          );
          resolve(response.getVerificationurl());
        },
      );
    });
  }

  /*
   * Check if user is authorised after biometric authentication
   * @param sessionID is the session ID of the user
   * @returns Boolean based on authentication
   */
  async isAuthorised(sessionID: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      logger.info(
        `EdgeAgentConnectorService: IsAuthorised started with sessionID=${sessionID}`,
      );

      if (!this.client) {
        const icErr = new Error("gRPC client not initialized");
        logger.error(
          "EdgeAgentConnectorService: Client is not initialzed when calling isAuthorised",
        );
        reject(icErr);
        return;
      }

      const request = new pb.IsAuthorisedReq();
      request.setSessionid(sessionID);

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        const tError = new Error("IsAuthorised call timed out");
        logger.error("EdgeAgentConnectorService: IsAuthorised timed out");
        reject(tError);
      }, this.callTimeoutMs);

      this.client.isAuthorised(
        request,
        (err: grpc.ServiceError | null, response: any) => {
          if (timedOut) return;
          clearTimeout(timer);

          if (err) {
            logger.error(
              `EdgeAgentConnectorService: IsAuthorised error: ${String(err)}`,
            );
            reject(err);
            return;
          }

          logger.info(
            `EdgeAgentConnectorService: IsAuthorised status is ${Boolean(response.getStatus())}`,
          );
          resolve(response.getStatus() || false);
        },
      );
    });
  }

  /*
   * Close gRPC connection to Edge Agent
   */
  close(): void {
    if (this.client) {
      logger.info("EdgeAgentConnectorService: closing gRPC client");
      grpc.closeClient(this.client);
    }
  }
}

/*
 * Parse gRPC error into user-friendly message
 */
export function parseGrpcError(error: any): string {
  const errorString = error.toString();

  logger.debug(
    `EdgeAgentConnectorService: parseGrpcError started with string=${errorString}`,
  );
  const host =
    process && process.env && process.env.EDGEAGENT_HOST
      ? process.env.EDGEAGENT_HOST
      : "localhost";
  const port =
    process && process.env && process.env.EDGEAGENT_PORT
      ? process.env.EDGEAGENT_PORT
      : "4040";

  // Check for gRPC UNAVAILABLE error
  if (
    error.code === grpc.status.UNAVAILABLE ||
    errorString.includes("UNAVAILABLE") ||
    errorString.includes("Connection refused")
  ) {
    return `Unable to connect to Scurid Edge Agent.\n\nPlease ensure the edge agent is running on ${host}:${port}`;
  }

  // Check for gRPC UNKNOWN error
  if (error.code === grpc.status.UNKNOWN || errorString.includes("UNKNOWN")) {
    return "Edge agent returned an error.\n\nPlease check the edge agent logs for details.";
  }

  // Check for gRPC UNAUTHENTICATED error
  if (
    error.code === grpc.status.UNAUTHENTICATED ||
    errorString.includes("UNAUTHENTICATED")
  ) {
    return "Authentication failed.\n\nPlease check your credentials.";
  }

  // Check for gRPC PERMISSION_DENIED error
  if (
    error.code === grpc.status.PERMISSION_DENIED ||
    errorString.includes("PERMISSION_DENIED")
  ) {
    return "Access denied.\n\nYou do not have permission to access this resource.";
  }

  // Check for gRPC DEADLINE_EXCEEDED error
  if (
    error.code === grpc.status.DEADLINE_EXCEEDED ||
    errorString.includes("DEADLINE_EXCEEDED")
  ) {
    return "Request timed out.\n\nThe edge agent took too long to respond.";
  }

  // Default error message
  return "An unexpected error occurred.\n\nPlease try again later.";
}
