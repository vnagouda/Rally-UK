import { LoggerService, Injectable } from '@nestjs/common';

const SENSITIVE_KEYS = new Set([
  'phone',
  'authorization',
  'code',
  'token',
  'accessToken',
  'refreshToken',
  'password',
  'secret',
  'cardNumber',
  'cvc',
]);

export function redactSensitiveData(data: any): any {
  if (data === null || data === undefined) return data;
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item));
  }

  const redacted: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEYS.has(key)) {
      redacted[key] = '[REDACTED]';
    } else if (typeof value === 'object') {
      redacted[key] = redactSensitiveData(value);
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}

@Injectable()
export class StructuredLogger implements LoggerService {
  private formatLog(level: string, message: any, ...optionalParams: any[]) {
    const meta =
      optionalParams[0] && typeof optionalParams[0] === 'object'
        ? optionalParams[0]
        : {};
    const context =
      optionalParams[1] ||
      (typeof optionalParams[0] === 'string' ? optionalParams[0] : undefined);
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      msg: typeof message === 'string' ? message : JSON.stringify(message),
      context,
      ...redactSensitiveData(meta),
    };
    return JSON.stringify(entry);
  }

  log(message: any, ...optionalParams: any[]) {
    console.log(this.formatLog('info', message, ...optionalParams));
  }

  error(message: any, ...optionalParams: any[]) {
    console.error(this.formatLog('error', message, ...optionalParams));
  }

  warn(message: any, ...optionalParams: any[]) {
    console.warn(this.formatLog('warn', message, ...optionalParams));
  }

  debug?(message: any, ...optionalParams: any[]) {
    console.debug(this.formatLog('debug', message, ...optionalParams));
  }

  verbose?(message: any, ...optionalParams: any[]) {
    console.log(this.formatLog('verbose', message, ...optionalParams));
  }
}
