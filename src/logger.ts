import { pino, type DestinationStream, type Logger } from "pino";

/**
 * Paths pino removes from every log line. The client never logs the key or
 * its headers, so this is a second line of defence.
 */
const REDACT_PATHS = [
  "toolsApiKey",
  "*.toolsApiKey",
  "authorization",
  "*.authorization",
  "headers.authorization",
  "*.headers.authorization",
];

export const createLogger = (
  level: string,
  destination?: DestinationStream,
): Logger =>
  pino({ level, redact: { paths: REDACT_PATHS, remove: true } }, destination);
